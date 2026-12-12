"""
Router: Tin Tuyển Dụng (Job Postings)
"""
import os
import secrets
from typing import Optional, List
from pydantic import BaseModel
from fastapi import APIRouter, Depends, Header, HTTPException, Query, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import or_, desc, func, text, bindparam, inspect
from sqlalchemy.exc import IntegrityError
from datetime import date, datetime
from src.database import get_db
from src.models.job import JobPosting, JobApplication
from src.models.skill import ExtractedSkill
from src.models.user import User
from src.core.security import require_role

router = APIRouter()


# ── Pydantic Schemas ─────────────────────────────────────────────
class JobCreate(BaseModel):
    title: str
    company: str
    location: str = "Cần Thơ"
    industry: str
    description: Optional[str] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    posted_date: Optional[date] = None
    source_url: Optional[str] = None
    source_platform: Optional[str] = "Thủ công"
    employer_id: Optional[int] = None
    skills: Optional[List[str]] = []


class JobOut(BaseModel):
    id: int
    employer_id: Optional[int] = None
    title: str
    company: str
    location: Optional[str] = None
    industry: Optional[str] = None
    description: Optional[str] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    posted_date: Optional[date] = None
    source_url: Optional[str] = None
    source_platform: Optional[str] = None
    ai_classified: bool = False
    skills: List[str] = []
    applications_count: int = 0
    source_origin: str = "job_postings"
    source_3nf_job_id: Optional[int] = None
    can_apply: bool = True

    class Config:
        from_attributes = True


class JobListResponse(BaseModel):
    total: int
    page: int
    limit: int
    items: List[JobOut]


class ApplicationCreate(BaseModel):
    cv_snapshot_text: Optional[str] = None


class ApplicationOut(BaseModel):
    id: int
    job_id: int
    candidate_id: int
    candidate_name: str
    candidate_email: str
    status: str
    cv_snapshot_text: Optional[str] = None
    applied_at: Optional[datetime] = None


# ── Canonical Collision-Free 3NF + ORM `job_postings` Engine (F12-01) ────
# Unmirrored 3NF catalog rows use canonical ID = CATALOG_3NF_ID_OFFSET + jobs.job_id,
# eliminating any PK collision with native `job_postings.id` (1..999,999).
CATALOG_3NF_ID_OFFSET = 1_000_000

_INDUSTRY_CODE_MAP = {
    "it": "IT",
    "it & công nghệ": "IT",
    "công nghệ thông tin": "IT",
    "tourism": "TOURISM",
    "du lịch & khách sạn": "TOURISM",
    "du lịch - nhà hàng - khách sạn": "TOURISM",
    "logistics": "LOGISTICS",
    "logistics & xnk": "LOGISTICS",
    "logistics - kho vận - chuỗi cung ứng": "LOGISTICS",
    "economics": "ACCOUNTING",
    "kinh tế & tài chính": "ACCOUNTING",
    "accounting": "ACCOUNTING",
    "kế toán - kiểm toán - tài chính - thuế": "ACCOUNTING",
}

_INDUSTRY_ORM_SYNONYMS = {
    "IT": ["IT", "IT & Công nghệ", "Công nghệ Thông tin", "Công nghệ thông tin"],
    "TOURISM": ["tourism", "TOURISM", "Du lịch & Khách sạn", "Du lịch - Nhà hàng - Khách sạn"],
    "LOGISTICS": ["logistics", "LOGISTICS", "Logistics & XNK", "Logistics - Kho vận - Chuỗi cung ứng"],
    "ACCOUNTING": ["economics", "ACCOUNTING", "Kinh tế & Tài chính", "Kế toán - Kiểm toán - Tài chính - Thuế"],
}


def _has_3nf_jobs_table(db: Session) -> bool:
    try:
        return bool(inspect(db.get_bind()).has_table("jobs"))
    except Exception:
        return False


def _normalize_location(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    parts = sorted({p.strip() for p in str(raw).split(",") if p.strip()})
    return ", ".join(parts) if parts else None


def _normalize_text_opt(raw: Optional[str]) -> Optional[str]:
    if raw is None:
        return None
    s = str(raw).strip()
    return s if s else None


def _fetch_3nf_skills_map(db: Session, job_ids: List[int]) -> dict:
    if not job_ids:
        return {}
    stmt = text(
        "SELECT js.job_id, s.skill_name "
        "FROM job_skills js "
        "JOIN skills s ON js.skill_id = s.skill_id "
        "WHERE js.job_id IN :job_ids "
        "ORDER BY js.job_id, s.skill_name"
    ).bindparams(bindparam("job_ids", expanding=True))
    skills_map: dict[int, List[str]] = {}
    for row in db.execute(stmt, {"job_ids": job_ids}).fetchall():
        skills_map.setdefault(int(row[0]), []).append(str(row[1]))
    return skills_map


def _build_unified_filters(industry: Optional[str], q: Optional[str]):
    jp_clauses = ["jp.is_deleted = 0"]
    j3_clauses = [
        "j.status = 'active'",
        "NOT EXISTS (SELECT 1 FROM job_postings jp_m WHERE jp_m.source_3nf_job_id = j.job_id)",
    ]
    params: dict = {"id_offset": CATALOG_3NF_ID_OFFSET}
    expanding_params: list = []

    if industry and industry.strip() and industry.strip() != "Tất cả":
        ind_clean = industry.strip()
        code = _INDUSTRY_CODE_MAP.get(ind_clean.lower())
        if code:
            synonyms = list({ind_clean, *_INDUSTRY_ORM_SYNONYMS.get(code, [])})
            jp_clauses.append("jp.industry IN :jp_ind_list")
            params["jp_ind_list"] = synonyms
            expanding_params.append("jp_ind_list")
            j3_clauses.append("i.industry_code = :ind_code")
            params["ind_code"] = code
        else:
            jp_clauses.append("jp.industry = :ind_exact")
            j3_clauses.append("i.industry_name_vi = :ind_exact")
            params["ind_exact"] = ind_clean

    if q and q.strip():
        q_like = f"%{q.strip()}%"
        jp_clauses.append("(jp.title LIKE :q_like OR jp.company LIKE :q_like OR jp.description LIKE :q_like)")
        j3_clauses.append("(j.title LIKE :q_like OR c.company_name LIKE :q_like OR j.description LIKE :q_like)")
        params["q_like"] = q_like

    return " AND ".join(jp_clauses), " AND ".join(j3_clauses), params, expanding_params


def _query_unified_jobs(
    db: Session,
    industry: Optional[str] = None,
    q: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    source: Optional[str] = None,
) -> tuple[int, List[JobOut]]:
    """
    Canonical SQL UNION across active native `job_postings` and unmirrored active 3NF `jobs`.
    - When `source == "employer"`, returns ONLY active native employer-owned `job_postings`
      (excludes unowned catalog/3NF rows so the candidate Jobs portal shows direct employer postings).
    - Otherwise deduplicates mirrored jobs via `job_postings.source_3nf_job_id` (deleted mirrors stay hidden),
      uses collision-free canonical IDs (`id` for ORM rows, `1_000_000 + job_id` for 3NF catalog),
      performs filter, exact total count, deterministic ordering, and LIMIT/OFFSET inside SQL,
      and preserves truthful nullable location/industry/ai_classified provenance.
    """
    source_norm = source.strip().lower() if isinstance(source, str) else "all"
    employer_only = source_norm == "employer"

    if employer_only or not _has_3nf_jobs_table(db):
        query = db.query(JobPosting).filter(JobPosting.is_deleted == False)
        if employer_only:
            query = query.filter(JobPosting.employer_id.isnot(None))
        if industry and industry.strip() and industry.strip() != "Tất cả":
            code = _INDUSTRY_CODE_MAP.get(industry.strip().lower())
            if code:
                synonyms = list({industry.strip(), *_INDUSTRY_ORM_SYNONYMS.get(code, [])})
                query = query.filter(JobPosting.industry.in_(synonyms))
            else:
                query = query.filter(JobPosting.industry == industry.strip())
        if q and q.strip():
            ql = f"%{q.strip()}%"
            query = query.filter(
                or_(
                    JobPosting.title.ilike(ql),
                    JobPosting.company.ilike(ql),
                    JobPosting.description.ilike(ql),
                )
            )
        total = query.count()
        rows = query.order_by(desc(JobPosting.id)).offset(max(0, offset)).limit(limit).all()
        job_ids = [j.id for j in rows]
        extracted = (
            db.query(ExtractedSkill).filter(ExtractedSkill.job_id.in_(job_ids)).all()
            if job_ids
            else []
        )
        skills_map: dict[int, List[str]] = {}
        for es in extracted:
            skills_map.setdefault(es.job_id, []).append(es.skill_name)
        items = [
            JobOut(
                id=j.id,
                employer_id=j.employer_id,
                title=j.title,
                company=j.company,
                location=_normalize_location(j.location),
                industry=_normalize_text_opt(j.industry),
                description=j.description,
                salary_min=j.salary_min,
                salary_max=j.salary_max,
                posted_date=j.posted_date,
                source_url=j.source_url,
                source_platform=j.source_platform,
                ai_classified=bool(j.ai_classified),
                skills=skills_map.get(j.id, []),
                source_origin="employer" if j.employer_id else "job_postings",
                source_3nf_job_id=j.source_3nf_job_id,
                can_apply=True,
            )
            for j in rows
        ]
        return total, items

    jp_where, j3_where, params, expanding_params = _build_unified_filters(industry, q)

    count_stmt = text(
        f"SELECT ("
        f"  (SELECT COUNT(*) FROM job_postings jp WHERE {jp_where}) + "
        f"  (SELECT COUNT(*) FROM jobs j "
        f"   LEFT JOIN companies c ON j.company_id = c.company_id "
        f"   LEFT JOIN positions p ON j.position_id = p.position_id "
        f"   LEFT JOIN industries i ON p.industry_id = i.industry_id "
        f"   WHERE {j3_where})"
        f") AS total_cnt"
    )
    for ep in expanding_params:
        count_stmt = count_stmt.bindparams(bindparam(ep, expanding=True))
    total = int(db.execute(count_stmt, params).scalar() or 0)
    if total == 0:
        return 0, []

    is_mysql = getattr(getattr(db, "bind", None), "dialect", None) is not None and db.bind.dialect.name == "mysql"

    def _u(expr: str) -> str:
        return f"CONVERT({expr} USING utf8mb4) COLLATE utf8mb4_unicode_ci" if is_mysql else expr

    c_company_expr = _u("COALESCE(c.company_name, 'Chưa xác định')")
    c_loc_expr = _u(
        "(SELECT GROUP_CONCAT(DISTINCT pr.province_name) "
        "FROM job_locations jl JOIN provinces pr ON jl.province_id = pr.province_id "
        "WHERE jl.job_id = j.job_id)"
    )
    c_source_expr = _u("'Skill Intelligence 3NF'")

    union_stmt = text(
        f"SELECT * FROM ("
        f"  SELECT "
        f"    jp.id AS canonical_id, "
        f"    jp.employer_id AS employer_id, "
        f"    {_u('jp.title')} AS title, "
        f"    {_u('jp.company')} AS company_name, "
        f"    {_u('jp.location')} AS location_name, "
        f"    {_u('jp.industry')} AS industry_name, "
        f"    {_u('jp.description')} AS description, "
        f"    jp.salary_min AS salary_min, "
        f"    jp.salary_max AS salary_max, "
        f"    jp.posted_date AS posted_date, "
        f"    {_u('jp.source_url')} AS source_url, "
        f"    {_u('jp.source_platform')} AS source_platform, "
        f"    CASE WHEN jp.ai_classified THEN 1 ELSE 0 END AS ai_classified, "
        f"    jp.source_3nf_job_id AS source_3nf_job_id, "
        f"    1 AS is_native, "
        f"    CASE WHEN jp.employer_id IS NOT NULL THEN 0 ELSE 1 END AS sort_bucket "
        f"  FROM job_postings jp "
        f"  WHERE {jp_where} "
        f"  UNION ALL "
        f"  SELECT "
        f"    (j.job_id + :id_offset) AS canonical_id, "
        f"    j.posted_by_employer_id AS employer_id, "
        f"    {_u('j.title')} AS title, "
        f"    {c_company_expr} AS company_name, "
        f"    {c_loc_expr} AS location_name, "
        f"    {_u('i.industry_name_vi')} AS industry_name, "
        f"    {_u('j.description')} AS description, "
        f"    j.salary_min_vnd AS salary_min, "
        f"    j.salary_max_vnd AS salary_max, "
        f"    j.posted_date AS posted_date, "
        f"    NULL AS source_url, "
        f"    {c_source_expr} AS source_platform, "
        f"    CASE WHEN EXISTS (SELECT 1 FROM job_skills js2 WHERE js2.job_id = j.job_id) THEN 1 ELSE 0 END AS ai_classified, "
        f"    j.job_id AS source_3nf_job_id, "
        f"    0 AS is_native, "
        f"    CASE WHEN j.posted_by_employer_id IS NOT NULL THEN 1 ELSE 2 END AS sort_bucket "
        f"  FROM jobs j "
        f"  LEFT JOIN companies c ON j.company_id = c.company_id "
        f"  LEFT JOIN positions p ON j.position_id = p.position_id "
        f"  LEFT JOIN industries i ON p.industry_id = i.industry_id "
        f"  WHERE {j3_where}"
        f") AS unified_jobs "
        f"ORDER BY sort_bucket ASC, (posted_date IS NULL) ASC, posted_date DESC, canonical_id DESC "
        f"LIMIT :lim OFFSET :off"
    )
    for ep in expanding_params:
        union_stmt = union_stmt.bindparams(bindparam(ep, expanding=True))
    rows = db.execute(union_stmt, {**params, "lim": int(limit), "off": max(0, int(offset))}).fetchall()

    native_ids = [int(r[0]) for r in rows if int(r[14]) == 1]
    catalog_3nf_ids = [int(r[13]) for r in rows if int(r[14]) == 0 and r[13] is not None]
    mirrored_3nf_ids = [int(r[13]) for r in rows if int(r[14]) == 1 and r[13] is not None]

    orm_skills: dict[int, List[str]] = {}
    if native_ids:
        for es in db.query(ExtractedSkill).filter(ExtractedSkill.job_id.in_(native_ids)).all():
            orm_skills.setdefault(es.job_id, []).append(es.skill_name)
    nf_skills = _fetch_3nf_skills_map(db, list(set(catalog_3nf_ids + mirrored_3nf_ids)))

    items: List[JobOut] = []
    for r in rows:
        cid = int(r[0])
        emp_id = int(r[1]) if r[1] is not None else None
        is_native = int(r[14]) == 1
        src_3nf_id = int(r[13]) if r[13] is not None else None
        if is_native:
            skills = orm_skills.get(cid) or (nf_skills.get(src_3nf_id, []) if src_3nf_id else [])
            origin = "employer" if emp_id else "job_postings"
            can_apply = True
        else:
            skills = nf_skills.get(src_3nf_id, []) if src_3nf_id else []
            origin = "3nf_catalog"
            can_apply = emp_id is not None

        items.append(
            JobOut(
                id=cid,
                employer_id=emp_id,
                title=str(r[2] or ""),
                company=str(r[3] or "Chưa xác định"),
                location=_normalize_location(r[4]),
                industry=_normalize_text_opt(r[5]),
                description=r[6],
                salary_min=int(r[7]) if r[7] is not None else None,
                salary_max=int(r[8]) if r[8] is not None else None,
                posted_date=r[9],
                source_url=r[10],
                source_platform=r[11],
                ai_classified=bool(r[12]),
                skills=skills,
                source_origin=origin,
                source_3nf_job_id=src_3nf_id,
                can_apply=can_apply,
            )
        )
    return total, items


def _get_3nf_job(db: Session, raw_3nf_id: int) -> Optional[JobOut]:
    if not _has_3nf_jobs_table(db):
        return None
    row = db.execute(
        text(
            "SELECT "
            "  j.job_id, j.posted_by_employer_id, j.title, "
            "  COALESCE(c.company_name, 'Chưa xác định'), "
            "  (SELECT GROUP_CONCAT(DISTINCT pr.province_name) "
            "   FROM job_locations jl "
            "   JOIN provinces pr ON jl.province_id = pr.province_id "
            "   WHERE jl.job_id = j.job_id), "
            "  i.industry_name_vi, "
            "  j.description, j.salary_min_vnd, j.salary_max_vnd, j.posted_date, "
            "  CASE WHEN EXISTS (SELECT 1 FROM job_skills js2 WHERE js2.job_id = j.job_id) THEN 1 ELSE 0 END "
            "FROM jobs j "
            "LEFT JOIN companies c ON j.company_id = c.company_id "
            "LEFT JOIN positions p ON j.position_id = p.position_id "
            "LEFT JOIN industries i ON p.industry_id = i.industry_id "
            "WHERE j.job_id = :jid AND j.status = 'active'"
        ),
        {"jid": int(raw_3nf_id)},
    ).fetchone()
    if not row:
        return None
    jid = int(row[0])
    emp_id = int(row[1]) if row[1] is not None else None
    skills_map = _fetch_3nf_skills_map(db, [jid])
    return JobOut(
        id=CATALOG_3NF_ID_OFFSET + jid,
        employer_id=emp_id,
        title=str(row[2] or ""),
        company=str(row[3] or "Chưa xác định"),
        location=_normalize_location(row[4]),
        industry=_normalize_text_opt(row[5]),
        description=row[6],
        salary_min=int(row[7]) if row[7] is not None else None,
        salary_max=int(row[8]) if row[8] is not None else None,
        posted_date=row[9],
        source_url=None,
        source_platform="Skill Intelligence 3NF",
        ai_classified=bool(row[10]),
        skills=skills_map.get(jid, []),
        source_origin="3nf_catalog",
        source_3nf_job_id=jid,
        can_apply=emp_id is not None,
    )


def _resolve_job_for_apply(db: Session, job_id: int) -> JobPosting:
    """
    Resolve a canonical job ID into a concrete active `JobPosting` row for application.
    - Native ORM ID (< 1_000_000): must exist and not be deleted.
    - Canonical 3NF catalog ID (>= 1_000_000):
      * Never resurrects soft-deleted mirrors.
      * Rejects unowned crawled catalog jobs (posted_by_employer_id IS NULL) with 409 Conflict
        so candidates are never falsely told they applied to a nonexistent employer.
      * For employer-owned 3NF jobs, performs race-safe savepoint get-or-create mirror
        using auto-increment PK + UNIQUE(source_3nf_job_id) with zero PK collision.
    """
    if job_id < CATALOG_3NF_ID_OFFSET:
        job = db.query(JobPosting).filter(JobPosting.id == job_id, JobPosting.is_deleted == False).first()
        if not job:
            raise HTTPException(status_code=404, detail="Không tìm thấy tin tuyển dụng hoặc tin đã hết hạn")
        return job

    raw_3nf_id = job_id - CATALOG_3NF_ID_OFFSET
    existing_mirror = db.query(JobPosting).filter(JobPosting.source_3nf_job_id == raw_3nf_id).first()
    if existing_mirror:
        if existing_mirror.is_deleted:
            raise HTTPException(status_code=404, detail="Tin tuyển dụng này đã đóng hoặc bị xóa")
        return existing_mirror

    catalog_job = _get_3nf_job(db, raw_3nf_id)
    if not catalog_job:
        raise HTTPException(status_code=404, detail="Không tìm thấy tin tuyển dụng hoặc tin đã hết hạn")
    if catalog_job.employer_id is None:
        raise HTTPException(
            status_code=409,
            detail="Tin tuyển dụng tham khảo từ thị trường chưa có Nhà tuyển dụng tiếp nhận trực tiếp trên hệ thống. Vui lòng chọn tin 'Tuyển trực tiếp' để nộp hồ sơ.",
        )

    try:
        with db.begin_nested():
            mirrored = JobPosting(
                employer_id=catalog_job.employer_id,
                source_3nf_job_id=raw_3nf_id,
                title=catalog_job.title,
                company=catalog_job.company,
                location=catalog_job.location,
                industry=catalog_job.industry,
                description=catalog_job.description,
                salary_min=catalog_job.salary_min,
                salary_max=catalog_job.salary_max,
                posted_date=catalog_job.posted_date,
                source_platform=catalog_job.source_platform,
                ai_classified=catalog_job.ai_classified,
            )
            db.add(mirrored)
            db.flush()
            for skill_name in dict.fromkeys(catalog_job.skills):
                db.add(
                    ExtractedSkill(
                        job_id=mirrored.id,
                        skill_name=skill_name,
                        skill_category=catalog_job.industry or "general",
                        confidence=0.95,
                    )
                )
            db.flush()
            return mirrored
    except IntegrityError:
        # Under MySQL InnoDB REPEATABLE READ, a fresh transaction snapshot (rollback)
        # is required to observe the concurrently committed mirror row.
        db.rollback()
        winner = db.query(JobPosting).filter(
            JobPosting.source_3nf_job_id == raw_3nf_id,
            JobPosting.is_deleted == False,
        ).first()
        if winner:
            return winner
        raise HTTPException(status_code=404, detail="Tin tuyển dụng không còn khả dụng")


# ── Endpoints ────────────────────────────────────────────────────
@router.get("/", response_model=List[JobOut])
def list_jobs(
    industry: Optional[str] = Query(None, description="Lọc theo ngành"),
    q: Optional[str] = Query(None, description="Tìm kiếm từ khóa"),
    limit: int = Query(50, ge=1, le=2000),
    offset: int = Query(0, ge=0),
    source: Optional[str] = Query(None, description="Nguồn tin: 'all' (mặc định) hoặc 'employer' (chỉ tin nhà tuyển dụng tự đăng)"),
    db: Session = Depends(get_db),
):
    """Lấy danh sách tin tuyển dụng hợp nhất (ORM + 3NF) hoặc riêng tin nhà tuyển dụng (`source=employer`)."""
    source_norm = source.strip().lower() if isinstance(source, str) else "all"
    effective_limit = limit if source_norm == "employer" or not _has_3nf_jobs_table(db) else min(limit, 250)
    _, items = _query_unified_jobs(db, industry=industry, q=q, limit=effective_limit, offset=offset, source=source_norm)
    return items


@router.get("/paged", response_model=JobListResponse)
@router.get("/search", response_model=JobListResponse)
def list_jobs_paged(
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=100),
    offset: Optional[int] = Query(None, ge=0, description="Bỏ qua số bản ghi (offset)"),
    industry: Optional[str] = None,
    q: Optional[str] = None,
    source: Optional[str] = Query(None, description="Nguồn tin: 'all' (mặc định) hoặc 'employer' (chỉ tin nhà tuyển dụng tự đăng)"),
    db: Session = Depends(get_db),
):
    """Phân trang tin tuyển dụng hợp nhất (ORM + 3NF) hoặc riêng tin nhà tuyển dụng (`source=employer`)."""
    if offset is not None:
        actual_offset = max(0, offset)
        page = (actual_offset // limit) + 1
    else:
        actual_offset = (page - 1) * limit

    source_norm = source.strip().lower() if isinstance(source, str) else "all"
    total, items = _query_unified_jobs(db, industry=industry, q=q, limit=limit, offset=actual_offset, source=source_norm)
    return JobListResponse(total=total, page=page, limit=limit, items=items)


@router.get("/my-jobs", response_model=List[JobOut])
def get_my_jobs(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["employer", "admin"])),
):
    """Lấy danh sách tin tuyển dụng do chính nhà tuyển dụng tạo."""
    query = db.query(JobPosting).filter(JobPosting.is_deleted == False)
    if current_user.role == "employer":
        query = query.filter(JobPosting.employer_id == current_user.id)
    jobs = query.order_by(desc(JobPosting.id)).all()

    job_ids = [j.id for j in jobs]
    extracted = (
        db.query(ExtractedSkill)
        .filter(ExtractedSkill.job_id.in_(job_ids))
        .all()
    ) if job_ids else []

    skills_map = {}
    for es in extracted:
        skills_map.setdefault(es.job_id, []).append(es.skill_name)

    counts = dict(db.query(JobApplication.job_id, func.count(JobApplication.id))
                  .filter(JobApplication.job_id.in_(job_ids))
                  .group_by(JobApplication.job_id).all()) if job_ids else {}

    results = []
    for j in jobs:
        loc = (j.location and j.location.strip()) or "Cần Thơ"
        out = JobOut(
            id=j.id,
            employer_id=j.employer_id,
            title=j.title,
            company=j.company,
            location=loc,
            industry=j.industry,
            description=j.description,
            salary_min=j.salary_min,
            salary_max=j.salary_max,
            posted_date=j.posted_date,
            source_url=j.source_url,
            source_platform=j.source_platform,
            ai_classified=bool(j.ai_classified),
            skills=skills_map.get(j.id, []),
            applications_count=counts.get(j.id, 0),
        )
        results.append(out)
    return results


@router.post("/", response_model=JobOut, status_code=201)
def create_job(
    job: JobCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["employer", "admin"])),
):
    """
    Thêm tin tuyển dụng mới.
    - Yêu cầu đăng nhập: Role 'employer' hoặc 'admin'.
    - Nếu là 'employer': gán employer_id = current_user.id.
    - Nếu là 'admin': cho phép tạo bình thường (có thể gán employer_id từ payload hoặc current_user.id).
    - Không cho phép đăng tin ẩn danh.
    """
    owner = current_user.id if current_user.role == "employer" else job.employer_id or current_user.id
    return persist_job(job, owner, db)


@router.post("/crawler-ingest", response_model=JobOut, status_code=201, include_in_schema=False)
def ingest_crawler_job(
    job: JobCreate,
    db: Session = Depends(get_db),
    crawler_token: Optional[str] = Header(default=None, alias="X-Crawler-Ingest-Token"),
):
    expected = os.getenv("CRAWLER_RECRUITMENT_INGEST_TOKEN")
    if not expected:
        raise HTTPException(404, "Chưa cấu hình kênh nhập tin crawler")
    if not crawler_token or not secrets.compare_digest(crawler_token.encode(), expected.encode()):
        raise HTTPException(401, "Crawler chưa được xác thực")
    if job.employer_id is not None:
        raise HTTPException(422, "Tin từ crawler không được gán nhà tuyển dụng")
    return persist_job(job, None, db)


def persist_job(job: JobCreate, employer_id: Optional[int], db: Session) -> JobOut:
    data = job.model_dump(exclude={"skills", "employer_id"})
    db_job = JobPosting(**data, employer_id=employer_id)

    # Đảm bảo lưu đúng ngày và năm (năm 2026 theo mốc dữ liệu hệ thống)
    if not db_job.posted_date:
        today = date.today()
        # Đảm bảo năm là 2026 nếu hệ thống đang mô phỏng năm 2026
        target_year = 2026 if today.year < 2026 else today.year
        db_job.posted_date = date(target_year, today.month, today.day)

    db.add(db_job)
    db.flush()

    # Thêm kỹ năng nếu có
    if job.skills:
        for sk in job.skills:
            db.add(ExtractedSkill(
                job_id=db_job.id,
                skill_name=sk,
                skill_category=db_job.industry,
                confidence=0.95
            ))
    db.commit()
    db.refresh(db_job)

    loc = (db_job.location and db_job.location.strip()) or "Cần Thơ"
    return JobOut(
        id=db_job.id,
        employer_id=db_job.employer_id,
        title=db_job.title,
        company=db_job.company,
        location=loc,
        industry=db_job.industry,
        description=db_job.description,
        salary_min=db_job.salary_min,
        salary_max=db_job.salary_max,
        posted_date=db_job.posted_date,
        source_url=db_job.source_url,
        source_platform=db_job.source_platform,
        ai_classified=bool(db_job.ai_classified),
        skills=job.skills or []
    )


@router.put("/{job_id}", response_model=JobOut)
def update_job(job_id: int, payload: JobCreate, db: Session = Depends(get_db),
               user: User = Depends(require_role(["employer", "admin"]))):
    job = db.get(JobPosting, job_id)
    if not job or job.is_deleted:
        raise HTTPException(404, "Không tìm thấy tin tuyển dụng")
    if user.role != "admin" and job.employer_id != user.id:
        raise HTTPException(403, "Không có quyền sửa tin tuyển dụng")
    if not payload.title.strip() or not payload.company.strip():
        raise HTTPException(422, "Thiếu tiêu đề hoặc tên doanh nghiệp")
    for key, value in payload.model_dump(exclude={"skills", "employer_id"}, exclude_unset=True).items():
        setattr(job, key, value)
    if payload.skills is not None and "skills" in payload.model_fields_set:
        existing_skills = db.query(ExtractedSkill).filter_by(job_id=job_id)
        if set(payload.skills) != {row.skill_name for row in existing_skills}:
            existing_skills.delete()
            for skill in dict.fromkeys(payload.skills):
                db.add(ExtractedSkill(job_id=job_id, skill_name=skill, skill_category=job.industry, confidence=0.95))
    db.commit()
    return get_job(job_id, db)


@router.get("/my-applications")
def my_applications(db: Session = Depends(get_db), user: User = Depends(require_role(["candidate", "admin"]))):
    rows = db.query(JobApplication, JobPosting).join(JobPosting, JobPosting.id == JobApplication.job_id).filter(
        JobApplication.candidate_id == user.id
    ).order_by(JobApplication.id.desc()).all()
    return [{"id": a.id, "jobId": job.id, "jobTitle": job.title, "company": job.company,
             "location": job.location, "userId": user.id, "candidateEmail": user.email,
             "candidateName": user.full_name, "status": a.status,
             "appliedDateFull": a.applied_at.strftime("%d/%m/%Y") if a.applied_at else "",
             "appliedDate": a.applied_at.strftime("%d/%m") if a.applied_at else ""} for a, job in rows]


@router.get("/{job_id}", response_model=JobOut)
def get_job(job_id: int, db: Session = Depends(get_db)):
    if job_id >= CATALOG_3NF_ID_OFFSET:
        raw_3nf_id = job_id - CATALOG_3NF_ID_OFFSET
        mirrored = db.query(JobPosting).filter(JobPosting.source_3nf_job_id == raw_3nf_id).first()
        if mirrored:
            if mirrored.is_deleted:
                raise HTTPException(status_code=404, detail="Không tìm thấy tin tuyển dụng hoặc tin đã bị xóa")
            job = mirrored
        else:
            catalog = _get_3nf_job(db, raw_3nf_id)
            if not catalog:
                raise HTTPException(status_code=404, detail="Không tìm thấy tin tuyển dụng hoặc tin đã bị xóa")
            return catalog
    else:
        job = db.query(JobPosting).filter(JobPosting.id == job_id, JobPosting.is_deleted == False).first()
        if not job:
            raise HTTPException(status_code=404, detail="Không tìm thấy tin tuyển dụng hoặc tin đã bị xóa")

    extracted = db.query(ExtractedSkill).filter(ExtractedSkill.job_id == job.id).all()
    skills = [es.skill_name for es in extracted]
    if not skills and job.source_3nf_job_id and _has_3nf_jobs_table(db):
        skills = _fetch_3nf_skills_map(db, [job.source_3nf_job_id]).get(job.source_3nf_job_id, [])

    return JobOut(
        id=job.id,
        employer_id=job.employer_id,
        title=job.title,
        company=job.company,
        location=_normalize_location(job.location),
        industry=_normalize_text_opt(job.industry),
        description=job.description,
        salary_min=job.salary_min,
        salary_max=job.salary_max,
        posted_date=job.posted_date,
        source_url=job.source_url,
        source_platform=job.source_platform,
        ai_classified=bool(job.ai_classified),
        skills=skills,
        source_origin="employer" if job.employer_id else "job_postings",
        source_3nf_job_id=job.source_3nf_job_id,
        can_apply=True,
    )


@router.delete("/{job_id}")
def delete_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["employer", "admin"])),
):
    """Soft delete tin tuyển dụng. Admin có thể xóa mọi tin; Employer chỉ được xóa tin của chính họ."""
    job = db.query(JobPosting).filter(JobPosting.id == job_id, JobPosting.is_deleted == False).first()
    if not job:
        raise HTTPException(status_code=404, detail="Không tìm thấy tin tuyển dụng")

    if current_user.role == "employer" and job.employer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn chỉ có thể xóa tin tuyển dụng do chính bạn tạo")

    # Soft delete: bảo toàn dữ liệu lịch sử
    job.is_deleted = True
    db.commit()
    return {"message": "Đã xóa tin tuyển dụng thành công", "id": job_id}


@router.post("/{job_id}/apply", status_code=201)
def apply_to_job(
    job_id: int,
    payload: Optional[ApplicationCreate] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["candidate", "admin"])),
):
    """Sinh viên / Ứng viên ứng tuyển vào tin tuyển dụng."""
    job = _resolve_job_for_apply(db, job_id)

    db.query(User).filter_by(id=current_user.id).with_for_update().one()
    existing = db.query(JobApplication).filter(
        JobApplication.job_id == job.id,
        JobApplication.candidate_id == current_user.id,
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Bạn đã gửi đơn ứng tuyển vào vị trí này rồi")

    snapshot = payload.cv_snapshot_text if payload else (current_user.latest_cv_analysis or "Hồ sơ ứng viên")
    app = JobApplication(
        job_id=job.id,
        candidate_id=current_user.id,
        cv_snapshot_text=snapshot,
        status="applied",
        cv_original_text=snapshot,
        cv_original_filename="CV.txt",
        cv_original_mime="text/plain",
    )
    db.add(app)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Bạn đã gửi đơn ứng tuyển vào vị trí này rồi")
    db.refresh(app)
    return {
        "message": f"Ứng tuyển thành công vị trí '{job.title}' tại '{job.company}'",
        "application_id": app.id,
        "job_id": job.id,
    }


@router.post("/{job_id}/apply-cv", status_code=201)
async def apply_with_cv(job_id: int, file: UploadFile = File(...), db: Session = Depends(get_db),
                        user: User = Depends(require_role(["candidate", "admin"]))):
    """Validate the complete CV before saving a real application; no cloud analysis."""
    from src.services.cv_original import MAX_BYTES, validate_extract
    from starlette.concurrency import run_in_threadpool
    job = _resolve_job_for_apply(db, job_id)
    content = await file.read(MAX_BYTES + 1)
    await file.close()
    filename, mime, text = await run_in_threadpool(validate_extract, file.filename, content)
    # The same row lock also serializes concurrent text and file submissions.
    db.query(User).filter_by(id=user.id).with_for_update().one()
    if db.query(JobApplication).filter_by(job_id=job.id, candidate_id=user.id).first():
        raise HTTPException(400, "Bạn đã gửi đơn ứng tuyển vào vị trí này rồi")
    application = JobApplication(job_id=job.id, candidate_id=user.id, status="applied",
        cv_snapshot_text=text, cv_original_filename=filename, cv_original_mime=mime,
        cv_original_blob=content, cv_original_text=text if mime == "text/plain" else None)
    db.add(application)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(400, "Bạn đã gửi đơn ứng tuyển vào vị trí này rồi")
    db.refresh(application)
    return {"application_id": application.id, "job_id": job.id, "message": "Đã nộp hồ sơ và CV gốc",
            "extraction_status": "ready" if len("".join(text.split())) >= 40 else "unreadable"}


@router.get("/{job_id}/applications", response_model=List[ApplicationOut])
def get_job_applications(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["employer", "admin"])),
):
    """Nhà tuyển dụng xem danh sách ứng viên đã nộp đơn vào tin tuyển dụng của mình."""
    job = db.query(JobPosting).filter(JobPosting.id == job_id, JobPosting.is_deleted == False).first()
    if not job:
        raise HTTPException(status_code=404, detail="Không tìm thấy tin tuyển dụng")
    if current_user.role == "employer" and job.employer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Bạn không có quyền xem ứng viên của tin tuyển dụng này")

    apps = (
        db.query(JobApplication, User)
        .join(User, JobApplication.candidate_id == User.id)
        .filter(JobApplication.job_id == job_id)
        .order_by(desc(JobApplication.id))
        .all()
    )
    return [
        ApplicationOut(
            id=a.id,
            job_id=a.job_id,
            candidate_id=u.id,
            candidate_name=u.full_name,
            candidate_email=u.email,
            status=a.status,
            cv_snapshot_text=a.cv_snapshot_text,
            applied_at=a.applied_at,
        )
        for a, u in apps
    ]


@router.get("/stats/by-industry")
def stats_by_industry(db: Session = Depends(get_db)):
    """Thống kê số tin tuyển dụng theo ngành."""
    from sqlalchemy import func
    results = (
        db.query(JobPosting.industry, func.count(JobPosting.id).label("count"))
        .filter(JobPosting.is_deleted == False)
        .group_by(JobPosting.industry)
        .all()
    )
    return [{"industry": r.industry, "count": r.count} for r in results]
