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
    location: str
    industry: str
    description: Optional[str]
    salary_min: Optional[int]
    salary_max: Optional[int]
    posted_date: Optional[date]
    source_url: Optional[str]
    source_platform: Optional[str]
    ai_classified: bool
    skills: List[str] = []
    applications_count: int = 0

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


# ── 3NF `jobs` Fallback Helpers (Production MySQL 3NF Schema) ────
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


def _has_3nf_jobs_table(db: Session) -> bool:
    try:
        return bool(inspect(db.get_bind()).has_table("jobs"))
    except Exception:
        return False


def _build_3nf_filters(industry: Optional[str], q: Optional[str]):
    clauses = ["j.status = 'active'"]
    params = {}
    if industry and industry != "Tất cả":
        code = _INDUSTRY_CODE_MAP.get(industry.strip().lower())
        if code:
            clauses.append("i.industry_code = :ind_code")
            params["ind_code"] = code
        else:
            clauses.append("i.industry_name_vi = :ind_name")
            params["ind_name"] = industry.strip()
    if q and q.strip():
        clauses.append("(j.title LIKE :q_like OR c.company_name LIKE :q_like OR j.description LIKE :q_like)")
        params["q_like"] = f"%{q.strip()}%"
    return " AND ".join(clauses), params


def _fetch_3nf_skills_map(db: Session, job_ids: List[int]) -> dict:
    if not job_ids:
        return {}
    stmt = text(
        "SELECT js.job_id, s.skill_name "
        "FROM job_skills js "
        "JOIN skills s ON js.skill_id = s.skill_id "
        "WHERE js.job_id IN :job_ids"
    ).bindparams(bindparam("job_ids", expanding=True))
    skills_map = {}
    for row in db.execute(stmt, {"job_ids": job_ids}).fetchall():
        skills_map.setdefault(int(row[0]), []).append(str(row[1]))
    return skills_map


def _query_3nf_jobs(
    db: Session,
    industry: Optional[str] = None,
    q: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    exclude_ids: Optional[set] = None,
) -> tuple[int, List[JobOut]]:
    if not _has_3nf_jobs_table(db):
        return 0, []
    where_sql, params = _build_3nf_filters(industry, q)
    count_sql = text(
        f"SELECT COUNT(DISTINCT j.job_id) "
        f"FROM jobs j "
        f"LEFT JOIN companies c ON j.company_id = c.company_id "
        f"LEFT JOIN positions p ON j.position_id = p.position_id "
        f"LEFT JOIN industries i ON p.industry_id = i.industry_id "
        f"WHERE {where_sql}"
    )
    total = int(db.execute(count_sql, params).scalar() or 0)
    if total == 0:
        return 0, []

    rows_sql = text(
        f"SELECT "
        f"  j.job_id, "
        f"  j.posted_by_employer_id, "
        f"  j.title, "
        f"  COALESCE(c.company_name, 'Doanh nghiệp') AS company_name, "
        f"  COALESCE(MIN(pr.province_name), 'Cần Thơ') AS location_name, "
        f"  COALESCE(i.industry_name_vi, 'Công nghệ Thông tin') AS industry_name, "
        f"  j.description, "
        f"  j.salary_min_vnd, "
        f"  j.salary_max_vnd, "
        f"  j.posted_date "
        f"FROM jobs j "
        f"LEFT JOIN companies c ON j.company_id = c.company_id "
        f"LEFT JOIN positions p ON j.position_id = p.position_id "
        f"LEFT JOIN industries i ON p.industry_id = i.industry_id "
        f"LEFT JOIN job_locations jl ON j.job_id = jl.job_id "
        f"LEFT JOIN provinces pr ON jl.province_id = pr.province_id "
        f"WHERE {where_sql} "
        f"GROUP BY j.job_id, j.posted_by_employer_id, j.title, c.company_name, "
        f"         i.industry_name_vi, j.description, j.salary_min_vnd, j.salary_max_vnd, j.posted_date "
        f"ORDER BY j.posted_date DESC, j.job_id DESC "
        f"LIMIT :lim OFFSET :off"
    )
    query_params = {**params, "lim": int(limit), "off": int(offset)}
    rows = db.execute(rows_sql, query_params).fetchall()
    excluded = exclude_ids or set()
    kept_rows = [r for r in rows if int(r[0]) not in excluded]
    skills_map = _fetch_3nf_skills_map(db, [int(r[0]) for r in kept_rows])

    items: List[JobOut] = []
    for r in kept_rows:
        jid = int(r[0])
        items.append(
            JobOut(
                id=jid,
                employer_id=int(r[1]) if r[1] is not None else None,
                title=str(r[2] or ""),
                company=str(r[3] or "Doanh nghiệp"),
                location=str(r[4] or "Cần Thơ").strip() or "Cần Thơ",
                industry=str(r[5] or "Công nghệ Thông tin"),
                description=r[6],
                salary_min=int(r[7]) if r[7] is not None else None,
                salary_max=int(r[8]) if r[8] is not None else None,
                posted_date=r[9],
                source_url=None,
                source_platform="Skill Intelligence 3NF",
                ai_classified=True,
                skills=skills_map.get(jid, []),
            )
        )
    return total, items


def _get_3nf_job(db: Session, job_id: int) -> Optional[JobOut]:
    if not _has_3nf_jobs_table(db):
        return None
    row = db.execute(
        text(
            "SELECT "
            "  j.job_id, j.posted_by_employer_id, j.title, "
            "  COALESCE(c.company_name, 'Doanh nghiệp'), "
            "  COALESCE(MIN(pr.province_name), 'Cần Thơ'), "
            "  COALESCE(i.industry_name_vi, 'Công nghệ Thông tin'), "
            "  j.description, j.salary_min_vnd, j.salary_max_vnd, j.posted_date "
            "FROM jobs j "
            "LEFT JOIN companies c ON j.company_id = c.company_id "
            "LEFT JOIN positions p ON j.position_id = p.position_id "
            "LEFT JOIN industries i ON p.industry_id = i.industry_id "
            "LEFT JOIN job_locations jl ON j.job_id = jl.job_id "
            "LEFT JOIN provinces pr ON jl.province_id = pr.province_id "
            "WHERE j.job_id = :jid AND j.status = 'active' "
            "GROUP BY j.job_id, j.posted_by_employer_id, j.title, c.company_name, "
            "         i.industry_name_vi, j.description, j.salary_min_vnd, j.salary_max_vnd, j.posted_date"
        ),
        {"jid": int(job_id)},
    ).fetchone()
    if not row:
        return None
    skills_map = _fetch_3nf_skills_map(db, [int(row[0])])
    return JobOut(
        id=int(row[0]),
        employer_id=int(row[1]) if row[1] is not None else None,
        title=str(row[2] or ""),
        company=str(row[3] or "Doanh nghiệp"),
        location=str(row[4] or "Cần Thơ").strip() or "Cần Thơ",
        industry=str(row[5] or "Công nghệ Thông tin"),
        description=row[6],
        salary_min=int(row[7]) if row[7] is not None else None,
        salary_max=int(row[8]) if row[8] is not None else None,
        posted_date=row[9],
        source_url=None,
        source_platform="Skill Intelligence 3NF",
        ai_classified=True,
        skills=skills_map.get(int(row[0]), []),
    )


def _ensure_job_posting_from_3nf(db: Session, job_id: int) -> Optional[JobPosting]:
    job = db.query(JobPosting).filter(JobPosting.id == job_id, JobPosting.is_deleted == False).first()
    if job:
        return job
    fallback = _get_3nf_job(db, job_id)
    if not fallback:
        return None
    mirrored = JobPosting(
        id=fallback.id,
        employer_id=fallback.employer_id,
        title=fallback.title,
        company=fallback.company,
        location=fallback.location,
        industry=fallback.industry,
        description=fallback.description,
        salary_min=fallback.salary_min,
        salary_max=fallback.salary_max,
        posted_date=fallback.posted_date,
        source_platform=fallback.source_platform,
        ai_classified=True,
    )
    db.add(mirrored)
    db.flush()
    return mirrored


# ── Endpoints ────────────────────────────────────────────────────
@router.get("/", response_model=List[JobOut])
def list_jobs(
    industry: Optional[str] = Query(None, description="Lọc theo ngành"),
    q: Optional[str] = Query(None, description="Tìm kiếm từ khóa"),
    limit: int = Query(50, le=2000),
    offset: int = 0,
    db: Session = Depends(get_db),
):
    """Lấy danh sách tin tuyển dụng có kèm kỹ năng trích xuất."""
    query = db.query(JobPosting).filter(JobPosting.is_deleted == False)
    if industry and industry != "Tất cả":
        query = query.filter(JobPosting.industry == industry)
    if q:
        query = query.filter(
            or_(
                JobPosting.title.ilike(f"%{q}%"),
                JobPosting.company.ilike(f"%{q}%"),
                JobPosting.description.ilike(f"%{q}%")
            )
        )
    
    jobs = query.order_by(desc(JobPosting.id)).offset(offset).limit(limit).all()

    # Lấy kèm kỹ năng cho các jobs
    job_ids = [j.id for j in jobs]
    extracted = (
        db.query(ExtractedSkill)
        .filter(ExtractedSkill.job_id.in_(job_ids))
        .all()
    ) if job_ids else []

    skills_map = {}
    for es in extracted:
        skills_map.setdefault(es.job_id, []).append(es.skill_name)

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
            skills=skills_map.get(j.id, [])
        )
        results.append(out)

    # Supplement from 3NF `jobs` table on production MySQL when `job_postings` is empty or sparse
    remaining = min(limit, 250) - len(results)
    if remaining > 0 and _has_3nf_jobs_table(db):
        _, fallback_items = _query_3nf_jobs(
            db,
            industry=industry,
            q=q,
            limit=remaining,
            offset=offset if not results else 0,
            exclude_ids={r.id for r in results},
        )
        results.extend(fallback_items)

    return results


@router.get("/paged", response_model=JobListResponse)
@router.get("/search", response_model=JobListResponse)
def list_jobs_paged(
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=100),
    offset: Optional[int] = Query(None, description="Bỏ qua số bản ghi (offset)"),
    industry: Optional[str] = None,
    q: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """Phân trang tin tuyển dụng cho giao diện người dùng."""
    query = db.query(JobPosting).filter(JobPosting.is_deleted == False)
    if industry and industry != "Tất cả":
        query = query.filter(JobPosting.industry == industry)
    if q:
        query = query.filter(
            or_(
                JobPosting.title.ilike(f"%{q}%"),
                JobPosting.company.ilike(f"%{q}%"),
                JobPosting.description.ilike(f"%{q}%")
            )
        )

    total = query.count()
    if offset is not None:
        actual_offset = max(0, offset)
        page = (actual_offset // limit) + 1
    else:
        actual_offset = (page - 1) * limit

    if total == 0 and _has_3nf_jobs_table(db):
        total_3nf, items_3nf = _query_3nf_jobs(
            db, industry=industry, q=q, limit=limit, offset=actual_offset
        )
        return JobListResponse(total=total_3nf, page=page, limit=limit, items=items_3nf)

    jobs = query.order_by(desc(JobPosting.id)).offset(actual_offset).limit(limit).all()

    job_ids = [j.id for j in jobs]
    extracted = (
        db.query(ExtractedSkill)
        .filter(ExtractedSkill.job_id.in_(job_ids))
        .all()
    ) if job_ids else []

    skills_map = {}
    for es in extracted:
        skills_map.setdefault(es.job_id, []).append(es.skill_name)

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
            skills=skills_map.get(j.id, [])
        )
        results.append(out)

    return JobListResponse(total=total, page=page, limit=limit, items=results)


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
    job = db.query(JobPosting).filter(JobPosting.id == job_id, JobPosting.is_deleted == False).first()
    if not job:
        fallback = _get_3nf_job(db, job_id)
        if fallback:
            return fallback
        raise HTTPException(status_code=404, detail="Không tìm thấy tin tuyển dụng hoặc tin đã bị xóa")
    
    extracted = db.query(ExtractedSkill).filter(ExtractedSkill.job_id == job_id).all()
    skills = [es.skill_name for es in extracted]
    loc = (job.location and job.location.strip()) or "Cần Thơ"

    return JobOut(
        id=job.id,
        employer_id=job.employer_id,
        title=job.title,
        company=job.company,
        location=loc,
        industry=job.industry,
        description=job.description,
        salary_min=job.salary_min,
        salary_max=job.salary_max,
        posted_date=job.posted_date,
        source_url=job.source_url,
        source_platform=job.source_platform,
        ai_classified=bool(job.ai_classified),
        skills=skills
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
    job = _ensure_job_posting_from_3nf(db, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Không tìm thấy tin tuyển dụng hoặc tin đã hết hạn")

    db.query(User).filter_by(id=current_user.id).with_for_update().one()
    existing = db.query(JobApplication).filter(
        JobApplication.job_id == job_id,
        JobApplication.candidate_id == current_user.id,
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Bạn đã gửi đơn ứng tuyển vào vị trí này rồi")

    snapshot = payload.cv_snapshot_text if payload else (current_user.latest_cv_analysis or "Hồ sơ ứng viên")
    app = JobApplication(
        job_id=job_id,
        candidate_id=current_user.id,
        cv_snapshot_text=snapshot,
        status="applied",
        cv_original_text=snapshot,
        cv_original_filename="CV.txt",
        cv_original_mime="text/plain",
    )
    db.add(app)
    db.commit()
    db.refresh(app)
    return {
        "message": f"Ứng tuyển thành công vị trí '{job.title}' tại '{job.company}'",
        "application_id": app.id,
    }


@router.post("/{job_id}/apply-cv", status_code=201)
async def apply_with_cv(job_id: int, file: UploadFile = File(...), db: Session = Depends(get_db),
                        user: User = Depends(require_role(["candidate", "admin"]))):
    """Validate the complete CV before saving a real application; no cloud analysis."""
    from src.services.cv_original import MAX_BYTES, validate_extract
    from starlette.concurrency import run_in_threadpool
    job = _ensure_job_posting_from_3nf(db, job_id)
    if not job:
        raise HTTPException(404, "Không tìm thấy tin tuyển dụng hoặc tin đã hết hạn")
    content = await file.read(MAX_BYTES + 1)
    await file.close()
    filename, mime, text = await run_in_threadpool(validate_extract, file.filename, content)
    # The same row lock also serializes concurrent text and file submissions.
    db.query(User).filter_by(id=user.id).with_for_update().one()
    if db.query(JobApplication).filter_by(job_id=job_id, candidate_id=user.id).first():
        raise HTTPException(400, "Bạn đã gửi đơn ứng tuyển vào vị trí này rồi")
    application = JobApplication(job_id=job_id, candidate_id=user.id, status="applied",
        cv_snapshot_text=text, cv_original_filename=filename, cv_original_mime=mime,
        cv_original_blob=content, cv_original_text=text if mime == "text/plain" else None)
    db.add(application)
    db.commit()
    db.refresh(application)
    return {"application_id": application.id, "message": "Đã nộp hồ sơ và CV gốc",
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
