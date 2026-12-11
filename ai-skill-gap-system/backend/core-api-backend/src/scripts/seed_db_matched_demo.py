"""Opt-in, create-only, idempotent demo seed that pulls REAL anonymized CVs from
`skill_intelligence` (`workers` + `cvs_raw`) and creates tailored JDs (`job_postings`)
matched to each candidate cohort on a single dedicated demo Employer account.

Usage inside `core-api` container:
    docker compose exec core-api python -m src.scripts.seed_db_matched_demo

Safety & ownership guarantees:
- Reads ONLY existing anonymized CVs from `skill_intelligence` (`workers`, `cvs_raw`).
  NEVER mutates `jobs`, `workers`, `cvs_raw`, `worker_skills`, or `job_skills`.
- Writes ONLY to OLTP recruitment tables (`users`, `companies`, `employers`,
  `job_postings`, `extracted_skills`, `filter_profiles`, `job_applications`,
  `analysis_runs`, `application_evidence`) via SQLAlchemy ORM.
- Uses 1 single dedicated demo employer account (`hr.mekong@example.com`, or an
  existing employer passed via `--employer-email`) and realistic candidate profiles
  backed directly by existing CVs from `cvs_raw` in `skill_intelligence` (no
  `@demo.local` debug badge in the UI).
- Strict create-only & idempotent: re-running creates 0 duplicates and never overwrites
  pre-existing user or employer accounts.
"""
import argparse
import hashlib
import json
import re
from datetime import date, datetime

from sqlalchemy import text

from src.core.security import get_password_hash
from src.database import SessionLocal
from src.models.evidence import AnalysisRun
from src.models.job import JobApplication, JobPosting
from src.models.quick_hire import FilterProfile
from src.models.skill import ExtractedSkill
from src.models.user import Company, Employer, User
from src.routers.application_evidence import persist_analysis
from src.services.evidence_matcher import digest

SEED_SOURCE_PLATFORM = "db_demo_seed"
SEED_EMPLOYER_EMAIL = "hr.mekong@example.com"
SEED_EMPLOYER_PASSWORD = "employer123"
SEED_EMPLOYER_NAME = "Trần Hoàng Nam"
SEED_EMPLOYER_PHONE = "02923888668"

COMPANY_NAME = "Công ty Cổ phần Giải pháp Công nghệ Số Mekong"
COMPANY_DESC = (
    "Doanh nghiệp phát triển nền tảng phần mềm quản trị, phân tích dữ liệu và giải pháp "
    "chuyển đổi số đa ngành tại khu vực Cần Thơ & Đồng bằng sông Cửu Long."
)

# 4 tailored JDs (1 per industry) matched directly to real CVs extracted from `cvs_raw`
DB_MATCHED_JDS = [
    {
        "slug": "db_demo_v1_it_java_cloud_backend",
        "title": "Kỹ Sư Phát Triển Backend Java & Cloud (SQL / AWS / Linux)",
        "industry": "IT",
        "location": "Cần Thơ (Hybrid)",
        "salary_min": 18000000,
        "salary_max": 32000000,
        "description": (
            "MÔ TẢ CÔNG VIỆC\n"
            "- Thiết kế, phát triển và bảo trì hệ thống dịch vụ Backend hiệu năng cao bằng Java và cơ sở dữ liệu SQL.\n"
            "- Triển khai, giám sát hạ tầng đám mây trên AWS và vận hành dịch vụ trên môi trường Linux.\n"
            "- Tham gia quy trình phát triển phần mềm theo mô hình Agile, quản lý mã nguồn và review code qua Git.\n\n"
            "YÊU CẦU ỨNG VIÊN\n"
            "- Thành thạo Java và SQL trong các dự án phần mềm thực tế.\n"
            "- Có kinh nghiệm làm việc với AWS, Linux, Git và quy trình Agile.\n\n"
            "QUYỀN LỢI\n"
            "- Lương 18 – 32 triệu VNĐ/tháng, thưởng tháng 13, bảo hiểm sức khỏe và làm việc Hybrid."
        ),
        "must_skills": ["Java", "SQL"],
        "nice_skills": ["AWS", "Linux", "Agile", "Git"],
        "candidates": [
            {"cv_id": 1113, "full_name": "Nguyễn Minh Khôi", "email": "minhkhoi.nguyen.dev@gmail.com", "cv_filename": "CV_Nguyen_Minh_Khoi.txt"},
            {"cv_id": 548, "full_name": "Trần Quốc Tuấn", "email": "quoctuan.tran.swe@gmail.com", "cv_filename": "CV_Tran_Quoc_Tuan.txt"},
            {"cv_id": 692, "full_name": "Lê Hoàng Anh", "email": "hoanganh.le.tech@gmail.com", "cv_filename": "CV_Le_Hoang_Anh.txt"},
        ],
    },
    {
        "slug": "db_demo_v1_econ_financial_accountant",
        "title": "Chuyên Viên Kế Toán Tài Chính & Dự Báo Ngân Sách (SAP / Audit)",
        "industry": "Kinh tế",
        "location": "Cần Thơ",
        "salary_min": 16000000,
        "salary_max": 28000000,
        "description": (
            "MÔ TẢ CÔNG VIỆC\n"
            "- Phụ trách nghiệp vụ kế toán tổng hợp (Accounting), lập báo cáo tài chính (Financial) định kỳ.\n"
            "- Thực hiện đối chiếu kiểm toán nội bộ (Audit), quản lý ngân sách và dự báo dòng tiền (Forecasting).\n"
            "- Vận hành dữ liệu hạch toán trên hệ thống SAP và phân tích bảng tính Excel nâng cao.\n\n"
            "YÊU CẦU ỨNG VIÊN\n"
            "- Tốt nghiệp chuyên ngành Kế toán, Kiểm toán hoặc Tài chính Doanh nghiệp.\n"
            "- Thành thạo Accounting, Financial, Excel; có kinh nghiệm Audit, SAP và Forecasting là lợi thế lớn.\n\n"
            "QUYỀN LỢI\n"
            "- Thu nhập 16 – 28 triệu VNĐ/tháng, thưởng KPI quý và hỗ trợ đào tạo chứng chỉ chuyên môn."
        ),
        "must_skills": ["Financial", "Excel"],
        "nice_skills": ["Accounting", "Audit", "SAP", "Forecasting"],
        "candidates": [
            {"cv_id": 1470, "full_name": "Phạm Thanh Thảo", "email": "thanhthao.pham.fin@gmail.com", "cv_filename": "CV_Pham_Thanh_Thao.txt"},
            {"cv_id": 1383, "full_name": "Đặng Ngọc Linh", "email": "ngoclinh.dang.acc@gmail.com", "cv_filename": "CV_Dang_Ngoc_Linh.txt"},
            {"cv_id": 1395, "full_name": "Võ Thành Đạt", "email": "thanhdat.vo.audit@gmail.com", "cv_filename": "CV_Vo_Thanh_Dat.txt"},
        ],
    },
    {
        "slug": "db_demo_v1_log_supply_chain_warehouse",
        "title": "Chuyên Viên Quản Trị Kho Vận & Chuỗi Cung Ứng (Inventory / SAP)",
        "industry": "Logistics",
        "location": "Cần Thơ / Đồng bằng sông Cửu Long",
        "salary_min": 15000000,
        "salary_max": 25000000,
        "description": (
            "MÔ TẢ CÔNG VIỆC\n"
            "- Điều phối vận hành kho (Warehouse), kiểm soát tồn kho (Inventory) và lịch giao nhận hàng hóa (Shipping).\n"
            "- Tham gia lập kế hoạch chuỗi cung ứng (Supply Chain), tối ưu luồng nhập – xuất – tồn.\n"
            "- Quản lý dữ liệu kho vận trên hệ thống SAP kết hợp tổng hợp báo cáo điều phối bằng Excel.\n\n"
            "YÊU CẦU ỨNG VIÊN\n"
            "- Kinh nghiệm vận hành Warehouse, Inventory và Shipping trong doanh nghiệp sản xuất hoặc Logistics.\n"
            "- Có kiến thức về Supply Chain, sử dụng thành thạo SAP và Excel.\n\n"
            "QUYỀN LỢI\n"
            "- Lương 15 – 25 triệu VNĐ/tháng, phụ cấp ăn trưa/đi lại và lộ trình lên Trưởng bộ phận Kho vận."
        ),
        "must_skills": ["Inventory", "Warehouse"],
        "nice_skills": ["Supply Chain", "SAP", "Excel", "Shipping"],
        "candidates": [
            {"cv_id": 572, "full_name": "Bùi Nhật Hào", "email": "nhathao.bui.scm@gmail.com", "cv_filename": "CV_Bui_Nhat_Hao.txt"},
            {"cv_id": 1139, "full_name": "Huỳnh Tấn Phát", "email": "tanphat.huynh.ops@gmail.com", "cv_filename": "CV_Huynh_Tan_Phat.txt"},
            {"cv_id": 1020, "full_name": "Đỗ Văn Thịnh", "email": "vanthinh.do.log@gmail.com", "cv_filename": "CV_Do_Van_Thinh.txt"},
        ],
    },
    {
        "slug": "db_demo_v1_tour_hospitality_coordinator",
        "title": "Chuyên Viên Điều Phối Kinh Doanh & Dịch Vụ Khách Sạn (Hospitality / Event)",
        "industry": "Du lịch",
        "location": "Cần Thơ",
        "salary_min": 13000000,
        "salary_max": 22000000,
        "description": (
            "MÔ TẢ CÔNG VIỆC\n"
            "- Điều phối kinh doanh dịch vụ khách sạn (Hospitality / Hotel), quản lý đặt phòng (Reservation) và bán gói dịch vụ (Sales).\n"
            "- Tổ chức và phối hợp các chương trình sự kiện, hội nghị khách hàng (Event).\n"
            "- Đảm bảo tiêu chuẩn chăm sóc khách hàng chuyên nghiệp (Customer Service) trước, trong và sau lưu trú.\n\n"
            "YÊU CẦU ỨNG VIÊN\n"
            "- Thành thạo nghiệp vụ Customer Service và Sales trong ngành dịch vụ.\n"
            "- Có kinh nghiệm Hospitality, Hotel, Reservation và tổ chức Event là điểm cộng lớn.\n\n"
            "QUYỀN LỢI\n"
            "- Lương 13 – 22 triệu VNĐ/tháng + hoa hồng kinh doanh, phí phục vụ và hỗ trợ bữa ăn theo ca."
        ),
        "must_skills": ["Customer Service", "Sales"],
        "nice_skills": ["Hospitality", "Hotel", "Event", "Reservation"],
        "candidates": [
            {"cv_id": 793, "full_name": "Lâm Bảo Ngọc", "email": "baongoc.lam.hosp@gmail.com", "cv_filename": "CV_Lam_Bao_Ngoc.txt"},
            {"cv_id": 961, "full_name": "Ngô Khánh Vy", "email": "khanhvy.ngo.event@gmail.com", "cv_filename": "CV_Ngo_Khanh_Vy.txt"},
            {"cv_id": 798, "full_name": "Phan Gia Huy", "email": "giahuy.phan.tour@gmail.com", "cv_filename": "CV_Phan_Gia_Huy.txt"},
        ],
    },
]


def _hash_slug(slug: str, employer_id: int | None = None) -> str:
    raw = f"{slug}:emp:{employer_id}" if employer_id else slug
    return hashlib.md5(raw.encode("utf-8")).hexdigest()


ALLOWED_SEED_PLATFORMS = (SEED_SOURCE_PLATFORM, "synthetic_seed")
SEED_JOB_HASHES = frozenset(_hash_slug(spec["slug"]) for spec in DB_MATCHED_JDS)


def _clean_cv_raw_text(raw: str) -> str:
    """Normalize mojibake punctuation from archived PDF text while keeping exact skill tokens verbatim."""
    if not raw:
        return ""
    replacements = {
        "\u00e2\u20ac\u00a2": "•",
        "\u00e2\u20ac\u201c": "–",
        "\u00e2\u20ac\u201d": "—",
        "\u00e2\u20ac\u2122": "'",
        "\u00e2\u20ac\u0153": '"',
        "\u00e2\u20ac\u009d": '"',
        "â€¢": "•",
        "â€“": "–",
        "â€”": "—",
        "â€™": "'",
        "â€œ": '"',
        "â€\x9d": '"',
        "â€‹": "",
        "Â": " ",
    }
    cleaned = raw
    for bad, good in replacements.items():
        cleaned = cleaned.replace(bad, good)
    cleaned = re.sub(r"[ \t]{2,}", " ", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()[:12000]


def _load_real_cv_from_db(db, cv_id: int) -> str:
    row = db.execute(
        text("SELECT raw_text FROM cvs_raw WHERE cv_id = :cv_id LIMIT 1"),
        {"cv_id": int(cv_id)},
    ).fetchone()
    if not row or not row[0]:
        raise RuntimeError(f"Không tìm thấy CV gốc cv_id={cv_id} trong bảng cvs_raw của skill_intelligence.")
    return _clean_cv_raw_text(str(row[0]))


def _load_worker_name_from_db(db, cv_id: int) -> str:
    row = db.execute(
        text("SELECT full_name FROM workers WHERE cv_raw_id = :cv_id OR worker_id = :cv_id ORDER BY (cv_raw_id = :cv_id) DESC LIMIT 1"),
        {"cv_id": int(cv_id)},
    ).fetchone()
    if row and row[0] and str(row[0]).strip():
        return str(row[0]).strip()
    return f"Ứng viên #{int(cv_id):04d}"


def _is_verified_demo_employer(db, user: User) -> bool:
    if user.role != "employer":
        return False
    linked = (
        db.query(JobPosting.id)
        .filter(
            JobPosting.employer_id == user.id,
            JobPosting.source_platform.in_(ALLOWED_SEED_PLATFORMS),
        )
        .first()
    )
    return linked is not None


def _is_verified_demo_candidate(db, user: User) -> bool:
    if user.role != "worker":
        return False
    linked = (
        db.query(JobApplication.id)
        .join(JobPosting, JobPosting.id == JobApplication.job_id)
        .filter(
            JobApplication.candidate_id == user.id,
            JobPosting.source_platform.in_(ALLOWED_SEED_PLATFORMS),
        )
        .first()
    )
    return linked is not None


def seed_db_matched_demo(db=None, employer_email: str | None = None) -> dict:
    owns_session = db is None
    db = db or SessionLocal()
    custom_target = bool(employer_email and employer_email.strip() and employer_email.strip().lower() != SEED_EMPLOYER_EMAIL)
    target_email = employer_email.strip() if custom_target else SEED_EMPLOYER_EMAIL
    stats = {
        "seed_employer_email": target_email,
        "employer_conflict_skipped": 0,
        "users_created": 0,
        "users_existing": 0,
        "users_conflict_skipped": 0,
        "jobs_created": 0,
        "jobs_existing": 0,
        "applications_created": 0,
        "applications_existing": 0,
        "profiles_created": 0,
        "profiles_existing": 0,
        "quick_hire_runs_created": 0,
        "quick_hire_runs_existing": 0,
        "job_evidence_runs_created": 0,
        "job_evidence_runs_existing": 0,
        "matched_summary": [],
    }
    try:
        pw_cache: dict[str, str] = {}

        def _pw(raw: str) -> str:
            if raw not in pw_cache:
                pw_cache[raw] = get_password_hash(raw)
            return pw_cache[raw]

        # 1. Resolve target employer account (never mutates pre-existing user fields)
        emp_user = db.query(User).filter_by(email=target_email).first()
        if custom_target:
            if not emp_user or emp_user.role != "employer" or emp_user.is_deleted:
                raise RuntimeError(f"Không tìm thấy tài khoản nhà tuyển dụng đang hoạt động với email: {target_email}")
            stats["users_existing"] += 1
            active_company_name = (emp_user.company_name or emp_user.full_name or COMPANY_NAME).strip()
        else:
            if emp_user:
                if not _is_verified_demo_employer(db, emp_user):
                    stats["employer_conflict_skipped"] += 1
                    db.commit()
                    return stats
                stats["users_existing"] += 1
            else:
                emp_user = User(
                    email=SEED_EMPLOYER_EMAIL,
                    password_hash=_pw(SEED_EMPLOYER_PASSWORD),
                    full_name=SEED_EMPLOYER_NAME,
                    role="employer",
                    company_name=COMPANY_NAME,
                    is_active=True,
                    is_deleted=False,
                )
                db.add(emp_user)
                db.flush()
                stats["users_created"] += 1
            active_company_name = COMPANY_NAME

            company = db.query(Company).filter_by(name=COMPANY_NAME).first()
            if not company:
                company = Company(
                    employer_id=emp_user.id,
                    name=COMPANY_NAME,
                    description=COMPANY_DESC,
                )
                db.add(company)
                db.flush()
            if not db.query(Employer).filter_by(user_id=emp_user.id).first():
                db.add(
                    Employer(
                        user_id=emp_user.id,
                        company_id=company.id,
                        contact_name=SEED_EMPLOYER_NAME,
                        phone=SEED_EMPLOYER_PHONE,
                        is_verified=True,
                    )
                )
                db.flush()

        # 2. Create tailored JDs & attach REAL CVs from `skill_intelligence.cvs_raw`
        for spec in DB_MATCHED_JDS:
            target_hash = _hash_slug(spec["slug"], employer_id=emp_user.id if custom_target else None)
            job = (
                db.query(JobPosting)
                .filter_by(
                    duplicate_hash=target_hash,
                    employer_id=emp_user.id,
                    source_platform=SEED_SOURCE_PLATFORM,
                )
                .first()
            )
            if job:
                stats["jobs_existing"] += 1
            else:
                job = JobPosting(
                    employer_id=emp_user.id,
                    title=spec["title"],
                    company=active_company_name,
                    location=spec["location"],
                    industry=spec["industry"],
                    description=spec["description"],
                    salary_min=spec["salary_min"],
                    salary_max=spec["salary_max"],
                    posted_date=date.today(),
                    source_platform=SEED_SOURCE_PLATFORM,
                    ai_classified=True,
                    is_deleted=False,
                    duplicate_hash=target_hash,
                )
                db.add(job)
                db.flush()
                stats["jobs_created"] += 1

            all_skills = list(spec["must_skills"]) + list(spec["nice_skills"])
            existing_skills = {
                row.skill_name.lower() for row in db.query(ExtractedSkill).filter_by(job_id=job.id).all()
            }
            for sk in all_skills:
                if sk.lower() not in existing_skills:
                    db.add(ExtractedSkill(job_id=job.id, skill_name=sk, skill_category=spec["industry"], confidence=0.95))

            items = (
                [{"label": sk, "kind": "skill", "level": "must"} for sk in spec["must_skills"]]
                + [{"label": sk, "kind": "skill", "level": "nice"} for sk in spec["nice_skills"]]
            )
            profile_name = "Tiêu chí tuyển dụng hiện tại"
            profile_hash = digest(json.dumps({"name": profile_name, "items": items}, sort_keys=True, ensure_ascii=False))
            profile = db.query(FilterProfile).filter_by(job_id=job.id).first()
            if profile:
                stats["profiles_existing"] += 1
            else:
                profile = FilterProfile(
                    job_id=job.id,
                    owner_user_id=emp_user.id,
                    name=profile_name,
                    items=items,
                    profile_hash=profile_hash,
                )
                db.add(profile)
                db.flush()
                stats["profiles_created"] += 1

            requirements = [item["label"] for item in profile.items]
            jd_summary = {"job_id": job.id, "title": job.title, "industry": job.industry, "candidates": []}

            for cand in spec["candidates"]:
                cand_name = cand["full_name"]
                u = db.query(User).filter_by(email=cand["email"]).first()
                if u:
                    if not _is_verified_demo_candidate(db, u):
                        stats["users_conflict_skipped"] += 1
                        continue
                    stats["users_existing"] += 1
                else:
                    u = User(
                        email=cand["email"],
                        password_hash=_pw("123456"),
                        full_name=cand_name,
                        role="worker",
                        is_active=True,
                        is_deleted=False,
                    )
                    db.add(u)
                    db.flush()
                    stats["users_created"] += 1

                app = db.query(JobApplication).filter_by(job_id=job.id, candidate_id=u.id).first()
                if app:
                    stats["applications_existing"] += 1
                else:
                    raw_cv = _load_real_cv_from_db(db, cand["cv_id"])
                    cv_header = (
                        f"HỒ SƠ ỨNG VIÊN\n"
                        f"Họ và tên: {cand_name}\n"
                        f"Email: {cand['email']}\n"
                        f"Vị trí ứng tuyển: {job.title}\n"
                        f"------------------------------------------------------------\n"
                    )
                    full_cv_text = cv_header + raw_cv
                    cv_filename = cand.get("cv_filename") or f"CV_{cand['cv_id']}.txt"
                    app = JobApplication(
                        job_id=job.id,
                        candidate_id=u.id,
                        cv_snapshot_text=full_cv_text,
                        cv_original_text=full_cv_text,
                        cv_original_filename=cv_filename,
                        cv_original_mime="text/plain",
                        status="applied",
                        applied_at=datetime.utcnow(),
                    )
                    db.add(app)
                    db.flush()
                    stats["applications_created"] += 1

                cv_hash = digest(app.cv_snapshot_text or "")

                existing_qh_run = (
                    db.query(AnalysisRun)
                    .filter_by(application_id=app.id, filter_profile_hash=profile.profile_hash, cv_hash=cv_hash)
                    .first()
                )
                if existing_qh_run:
                    stats["quick_hire_runs_existing"] += 1
                else:
                    persist_analysis(db, app, requirements, profile.profile_hash)
                    stats["quick_hire_runs_created"] += 1

                existing_job_run = (
                    db.query(AnalysisRun)
                    .filter(
                        AnalysisRun.application_id == app.id,
                        AnalysisRun.filter_profile_hash.is_(None),
                        AnalysisRun.cv_hash == cv_hash,
                    )
                    .first()
                )
                if existing_job_run:
                    stats["job_evidence_runs_existing"] += 1
                else:
                    persist_analysis(db, app, requirements, None)
                    stats["job_evidence_runs_created"] += 1

                jd_summary["candidates"].append({
                    "application_id": app.id,
                    "cv_id": cand["cv_id"],
                    "full_name": cand_name,
                    "email": cand["email"],
                })
            stats["matched_summary"].append(jd_summary)

        db.commit()
        return stats
    except Exception:
        db.rollback()
        raise
    finally:
        if owns_session:
            db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed DB-matched demo JDs and real CVs for an employer account.")
    parser.add_argument("--employer-email", default=None, help="Existing employer email to attach demo JDs to (defaults to synthetic hr.mekong@example.com)")
    args = parser.parse_args()
    result = seed_db_matched_demo(employer_email=args.employer_email)
    print(json.dumps(result, ensure_ascii=False, indent=2))
