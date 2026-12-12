"""
F12-01 Canonical 3NF + ORM `job_postings` Regression Suite.
Verifies:
- Collision-free canonical IDs when ORM job_postings.id == 3NF jobs.job_id (e.g. both == 1).
- Adding 1 native employer job NEVER hides 3NF catalog jobs in /paged, /search, or /list.
- Mirroring an owned 3NF job on first apply preserves exact total count (no drop to 1, no inflation).
- Deleted mirrored jobs & closed 3NF jobs are NEVER resurrected.
- Data honesty: missing locations -> None (never fabricated 'Cần Thơ'), multi-location aggregated,
  missing industry -> None, ai_classified reflects actual skill provenance.
- Applying to unowned crawled 3NF jobs returns honest 409 Conflict (no fake apply to nonexistent employer).
- Deterministic pagination across pages 1..last with zero duplicates and zero missing rows.
"""
from datetime import date
import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, text as sa_text
from sqlalchemy.orm import sessionmaker

from src.models.job import JobPosting, JobApplication
from src.models.skill import ExtractedSkill
from src.models.user import User
from src.modules.jobs.router import (
    CATALOG_3NF_ID_OFFSET,
    list_jobs,
    list_jobs_paged,
    get_job,
    apply_to_job,
    ApplicationCreate,
)


def _setup_mixed_db():
    engine = create_engine("sqlite:///:memory:")
    User.__table__.create(bind=engine)
    JobPosting.__table__.create(bind=engine)
    JobApplication.__table__.create(bind=engine)
    ExtractedSkill.__table__.create(bind=engine)

    with engine.begin() as conn:
        conn.execute(sa_text("CREATE TABLE industries (industry_id INTEGER PRIMARY KEY, industry_code TEXT, industry_name_vi TEXT)"))
        conn.execute(sa_text("CREATE TABLE positions (position_id INTEGER PRIMARY KEY, industry_id INTEGER, position_name TEXT)"))
        conn.execute(sa_text("CREATE TABLE companies (company_id INTEGER PRIMARY KEY, company_name TEXT)"))
        conn.execute(sa_text("CREATE TABLE provinces (province_id INTEGER PRIMARY KEY, province_name TEXT)"))
        conn.execute(sa_text("CREATE TABLE skills (skill_id INTEGER PRIMARY KEY, skill_name TEXT)"))
        conn.execute(sa_text(
            "CREATE TABLE jobs (job_id INTEGER PRIMARY KEY, posted_by_employer_id INTEGER, title TEXT, company_id INTEGER, "
            "position_id INTEGER, description TEXT, salary_min_vnd INTEGER, salary_max_vnd INTEGER, posted_date DATE, status TEXT)"
        ))
        conn.execute(sa_text("CREATE TABLE job_locations (job_location_id INTEGER PRIMARY KEY, job_id INTEGER, province_id INTEGER)"))
        conn.execute(sa_text("CREATE TABLE job_skills (job_id INTEGER, skill_id INTEGER)"))

        conn.execute(sa_text("INSERT INTO industries VALUES (1, 'IT', 'Công nghệ Thông tin'), (2, 'LOGISTICS', 'Logistics - Kho vận - Chuỗi cung ứng')"))
        conn.execute(sa_text("INSERT INTO positions VALUES (1, 1, 'Backend'), (2, 2, 'Supply Chain'), (3, NULL, 'Unknown Role')"))
        conn.execute(sa_text("INSERT INTO companies VALUES (1, 'Cong Ty Alpha'), (2, 'Cong Ty Beta')"))
        conn.execute(sa_text("INSERT INTO provinces VALUES (1, 'Hà Nội'), (2, 'TP. Hồ Chí Minh')"))
        conn.execute(sa_text("INSERT INTO skills VALUES (1, 'Python'), (2, 'SQL'), (3, 'Excel')"))

        # 5 3NF rows:
        # 1: active, unowned, 0 locations (tests honest None location & collision with ORM id=1)
        # 2: active, owned by employer id=10, multi-location (Hà Nội + TP. Hồ Chí Minh), has skills
        # 3: active, unowned, missing industry & 0 skills (tests honest None industry & ai_classified=False)
        # 4: closed 3NF job (must NEVER appear)
        # 5: active, will be soft-deleted mirror (must NEVER resurrect)
        conn.execute(sa_text(
            "INSERT INTO jobs VALUES "
            "(1, NULL, 'Kỹ sư Python 3NF', 1, 1, 'Phát triển hệ thống Python', 18000000, 30000000, '2026-09-10', 'active'),"
            "(2, 10, 'Chuyên viên Dữ liệu Owned', 2, 1, 'Phân tích SQL và Python', 22000000, 35000000, '2026-09-12', 'active'),"
            "(3, NULL, 'Vị trí chưa phân ngành', 1, 3, 'Mô tả chung', NULL, NULL, '2026-09-08', 'active'),"
            "(4, NULL, 'Tin đã đóng 3NF', 1, 1, 'Closed job', 10000000, 15000000, '2026-09-01', 'closed'),"
            "(5, 10, 'Tin mirror đã xóa', 2, 2, 'Deleted mirror', 15000000, 20000000, '2026-09-05', 'active')"
        ))
        conn.execute(sa_text("INSERT INTO job_locations VALUES (1, 2, 1), (2, 2, 2)"))
        conn.execute(sa_text("INSERT INTO job_skills VALUES (1, 1), (2, 1), (2, 2)"))

    SessionTest = sessionmaker(bind=engine)
    db = SessionTest()

    emp = User(id=10, email="emp@test.local", password_hash="x", full_name="Employer 10", role="employer")
    w1 = User(id=20, email="w1@test.local", password_hash="x", full_name="Worker 1", role="worker")
    w2 = User(id=21, email="w2@test.local", password_hash="x", full_name="Worker 2", role="worker")
    db.add_all([emp, w1, w2])
    # Native employer job with id=1 (direct raw ID collision with 3NF job_id=1!)
    native_job = JobPosting(
        id=1,
        employer_id=10,
        title="Lập trình viên Tuyển trực tiếp",
        company="Công ty Cổ phần 1 Thành viên",
        location="Cần Thơ",
        industry="Công nghệ thông tin",
        description="Tuyển trực tiếp backend Python",
        salary_min=10000000,
        salary_max=25000000,
        posted_date=date(2026, 9, 15),
        ai_classified=False,
        is_deleted=False,
    )
    # Soft-deleted mirror of 3NF job_id=5 (must NEVER resurrect from fallback!)
    deleted_mirror = JobPosting(
        id=2,
        employer_id=10,
        source_3nf_job_id=5,
        title="Tin mirror đã xóa",
        company="Cong Ty Beta",
        industry="Logistics",
        is_deleted=True,
    )
    db.add_all([native_job, deleted_mirror])
    db.commit()
    return db, w1, w2


def test_f12_01_mixed_union_collision_free_totals_and_pagination():
    db, _, _ = _setup_mixed_db()
    try:
        # Expected active unique jobs: ORM id=1 + 3NF (1, 2, 3) = 4 total (3NF #4 closed, #5 deleted mirror)
        paged = list_jobs_paged(page=1, limit=12, offset=None, industry=None, q=None, db=db)
        assert paged.total == 4
        assert len(paged.items) == 4

        ids = [j.id for j in paged.items]
        assert len(set(ids)) == 4
        assert 1 in ids
        assert (CATALOG_3NF_ID_OFFSET + 1) in ids
        assert (CATALOG_3NF_ID_OFFSET + 2) in ids
        assert (CATALOG_3NF_ID_OFFSET + 3) in ids
        assert (CATALOG_3NF_ID_OFFSET + 4) not in ids
        assert (CATALOG_3NF_ID_OFFSET + 5) not in ids

        # Paginate with limit=1 across all 4 pages: exact sequence, zero duplicates, zero loss
        walked = []
        for p in range(1, 5):
            r = list_jobs_paged(page=p, limit=1, offset=None, industry=None, q=None, db=db)
            assert r.total == 4
            assert len(r.items) == 1
            walked.append(r.items[0].id)
        assert walked == ids

        # list_jobs with offset matches paged order cleanly
        slice_list = list_jobs(industry=None, q=None, limit=2, offset=1, db=db)
        assert [j.id for j in slice_list] == ids[1:3]

        # Vietnamese search & IT industry filter match both native ORM & 3NF rows
        it_paged = list_jobs_paged(page=1, limit=12, offset=None, industry="IT", q="Python", db=db)
        assert it_paged.total == 3
        assert {j.id for j in it_paged.items} == {1, CATALOG_3NF_ID_OFFSET + 1, CATALOG_3NF_ID_OFFSET + 2}
    finally:
        db.close()


def test_f12_01_data_honesty_no_fabricated_location_industry_or_ai_flag():
    db, _, _ = _setup_mixed_db()
    try:
        j1 = get_job(CATALOG_3NF_ID_OFFSET + 1, db=db)
        assert j1.location is None, "Must NOT fabricate 'Cần Thơ' when job_locations has 0 rows"
        assert j1.ai_classified is True
        assert j1.can_apply is False

        j2 = get_job(CATALOG_3NF_ID_OFFSET + 2, db=db)
        assert j2.location == "Hà Nội, TP. Hồ Chí Minh", "Multi-location must not collapse via MIN()"
        assert j2.can_apply is True

        j3 = get_job(CATALOG_3NF_ID_OFFSET + 3, db=db)
        assert j3.industry is None, "Must NOT fabricate 'Công nghệ Thông tin' when industry is missing"
        assert j3.ai_classified is False, "Must NOT mark ai_classified=True with 0 skills"
        assert j3.location is None

        # Closed and soft-deleted mirror must 404
        with pytest.raises(HTTPException) as exc4:
            get_job(CATALOG_3NF_ID_OFFSET + 4, db=db)
        assert exc4.value.status_code == 404

        with pytest.raises(HTTPException) as exc5:
            get_job(CATALOG_3NF_ID_OFFSET + 5, db=db)
        assert exc5.value.status_code == 404
    finally:
        db.close()


def test_f12_01_apply_honesty_and_mirror_deduplication_preserves_total():
    db, w1, w2 = _setup_mixed_db()
    try:
        # 1. Applying to unowned crawled 3NF job MUST return 409 Conflict (honest contract)
        with pytest.raises(HTTPException) as exc_unowned:
            apply_to_job(CATALOG_3NF_ID_OFFSET + 1, ApplicationCreate(cv_snapshot_text="CV text"), db=db, current_user=w1)
        assert exc_unowned.value.status_code == 409

        # 2. Applying to employer-owned 3NF job mirrors safely with unique source_3nf_job_id
        before_total = list_jobs_paged(page=1, limit=12, offset=None, industry=None, q=None, db=db).total
        assert before_total == 4

        res1 = apply_to_job(CATALOG_3NF_ID_OFFSET + 2, ApplicationCreate(cv_snapshot_text="Worker 1 CV"), db=db, current_user=w1)
        assert res1["application_id"] > 0
        mirrored_job_id = res1["job_id"]
        assert mirrored_job_id != 1, "Must NOT collide with native ORM id=1"

        # Total MUST remain 4 (no drop to 1, no double-count to 5!)
        after_paged = list_jobs_paged(page=1, limit=12, offset=None, industry=None, q=None, db=db)
        assert after_paged.total == 4
        assert (CATALOG_3NF_ID_OFFSET + 2) not in {j.id for j in after_paged.items}
        assert mirrored_job_id in {j.id for j in after_paged.items}

        # 3. Second worker applying via the original canonical 3NF URL resolves the same mirror cleanly
        res2 = apply_to_job(CATALOG_3NF_ID_OFFSET + 2, ApplicationCreate(cv_snapshot_text="Worker 2 CV"), db=db, current_user=w2)
        assert res2["job_id"] == mirrored_job_id

        # 4. Duplicate apply by w1 returns clean 400 (not 500)
        with pytest.raises(HTTPException) as exc_dup:
            apply_to_job(CATALOG_3NF_ID_OFFSET + 2, ApplicationCreate(cv_snapshot_text="Dup CV"), db=db, current_user=w1)
        assert exc_dup.value.status_code == 400

        # 5. Direct detail URL via original canonical 3NF ID still resolves cleanly after mirroring
        detail = get_job(CATALOG_3NF_ID_OFFSET + 2, db=db)
        assert detail.id == mirrored_job_id
        assert set(detail.skills) == {"Python", "SQL"}
    finally:
        db.close()


def test_f12_01_employer_source_excludes_3nf_and_unowned_rows():
    db, _, _ = _setup_mixed_db()
    try:
        # Insert an unowned job_postings row (e.g., legacy mirror / crawler ingest with employer_id=None)
        unowned_orm = JobPosting(
            id=99,
            employer_id=None,
            title="Tin 3NF hoặc crawler không có nhà tuyển dụng",
            company="Cong Ty Unowned",
            location="Hà Nội",
            industry="Công nghệ thông tin",
            source_platform="Skill Intelligence 3NF",
            is_deleted=False,
        )
        db.add(unowned_orm)
        db.commit()

        # source="employer" returns ONLY active native employer-owned JobPosting rows (id=1)
        emp_list = list_jobs(industry=None, q=None, limit=100, offset=0, source="employer", db=db)
        assert [j.id for j in emp_list] == [1]
        assert emp_list[0].employer_id == 10
        assert emp_list[0].source_origin == "employer"

        emp_paged = list_jobs_paged(page=1, limit=12, offset=None, industry=None, q=None, source="employer", db=db)
        assert emp_paged.total == 1
        assert [j.id for j in emp_paged.items] == [1]

        # Default unified endpoints remain completely unaffected (id=1 + id=99 + 3 active unmirrored 3NF rows = 5)
        all_paged = list_jobs_paged(page=1, limit=12, offset=None, industry=None, q=None, db=db)
        assert all_paged.total == 5
    finally:
        db.close()
