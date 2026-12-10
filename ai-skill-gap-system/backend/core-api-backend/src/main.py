"""
AI Skill Gap System – Core API Backend
FastAPI application entrypoint
"""
import time
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import OperationalError
from src.core.security import require_role
from src.models.user import User

log = logging.getLogger("uvicorn.error")


def wait_for_db_and_init(max_retries: int = 15, delay: int = 4):
    """Chờ MySQL sẵn sàng rồi mới tạo bảng & migrate – tránh crash khi DB chưa ready."""
    from src.database import engine, Base, SessionLocal
    from sqlalchemy import text
    from src.models.user import User

    # Import tất cả models để SQLAlchemy biết cần tạo bảng nào
    import src.models.user     # noqa
    import src.models.job      # noqa
    import src.models.skill    # noqa
    import src.models.survey   # noqa
    import src.models.course   # noqa
    import src.models.evidence  # noqa
    import src.models.quick_hire  # noqa
    import src.models.notification  # noqa

    for attempt in range(1, max_retries + 1):
        try:
            log.info(f"[DB] Thử kết nối MySQL lần {attempt}/{max_retries}...")
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            log.info("[DB] Kết nối thành công! Khởi tạo bảng...")
            Base.metadata.create_all(bind=engine)

            # Tự động cập nhật cột mới nếu database đã tồn tại từ trước
            try:
                with engine.connect() as conn:
                    # 1. Bổ sung các cột vào users
                    def ensure_col(table: str, col: str, col_type: str):
                        try:
                            has_col = conn.execute(text(
                                f"SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = '{table}' AND column_name = '{col}'"
                            )).scalar()
                            if has_col == 0:
                                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {col_type}"))
                                log.info(f"[DB] Đã thêm cột {table}.{col}")
                        except Exception as e:
                            log.warning(f"[DB] Lỗi thêm cột {table}.{col}: {e}")

                    ensure_col("analysis_runs", "filter_profile_hash", "VARCHAR(64) NULL")
                    ensure_col("application_status_events", "notification_batch_id", "INT NULL")
                    ensure_col("job_applications", "cv_original_text", "TEXT NULL")
                    ensure_col("job_applications", "cv_original_filename", "VARCHAR(255) NULL")
                    ensure_col("job_applications", "cv_original_blob", "MEDIUMBLOB NULL")
                    ensure_col("job_applications", "cv_original_mime", "VARCHAR(80) NULL")
                    ensure_col("users", "full_name", "VARCHAR(150) NOT NULL DEFAULT ''")
                    ensure_col("users", "is_deleted", "BOOLEAN DEFAULT FALSE")
                    ensure_col("users", "is_active", "BOOLEAN DEFAULT TRUE")
                    ensure_col("users", "last_login_at", "TIMESTAMP NULL")
                    ensure_col("users", "company_name", "VARCHAR(200) NULL")
                    ensure_col("users", "company_logo_url", "VARCHAR(500) NULL")
                    ensure_col("users", "company_description", "TEXT NULL")
                    ensure_col("users", "latest_cv_analysis", "TEXT NULL")
                    ensure_col("companies", "employer_id", "INT UNSIGNED NULL")
                    ensure_col("companies", "logo_url", "VARCHAR(500) NULL")
                    ensure_col("companies", "description", "TEXT NULL")
                    ensure_col("companies", "created_at", "DATETIME DEFAULT CURRENT_TIMESTAMP")
                    ensure_col("employers", "created_at", "DATETIME DEFAULT CURRENT_TIMESTAMP")
                    ensure_col("course_providers", "created_at", "DATETIME DEFAULT CURRENT_TIMESTAMP")

                    # 2. Bổ sung các cột vào job_postings
                    ensure_col("job_postings", "employer_id", "INT NULL")
                    ensure_col("job_postings", "is_deleted", "BOOLEAN DEFAULT FALSE")

                    # 3. Bổ sung các cột vào survey_responses
                    ensure_col("survey_responses", "user_id", "INT NULL")

                    # 4. Bổ sung các cột vào course_recommendations
                    ensure_col("course_recommendations", "provider_id", "INT NULL")
                    ensure_col("course_recommendations", "created_at", "VARCHAR(50) NULL")
                    ensure_col("course_recommendations", "is_deleted", "BOOLEAN DEFAULT FALSE")
                    ensure_col("course_recommendations", "status", "VARCHAR(50) DEFAULT 'pending'")
                    ensure_col("course_recommendations", "click_count", "INT DEFAULT 0")
                    ensure_col("course_recommendations", "industry", "VARCHAR(50) NULL")
                    ensure_col("course_recommendations", "outcomes", "TEXT NULL")
                    ensure_col("course_recommendations", "skills_acquired", "TEXT NULL")
                    ensure_col("course_recommendations", "tools_acquired", "TEXT NULL")

                    # 5. Bổ sung cột nguồn khóa học & quiz vào ai_marketplace_courses
                    ensure_col("ai_marketplace_courses", "course_source", "VARCHAR(30) NOT NULL DEFAULT 'seller'")
                    ensure_col("ai_marketplace_courses", "quiz_json", "TEXT NULL")

                    conn.commit()
            except Exception as mig_err:
                log.warning(f"[DB] Bổ sung cột khóa ngoại: {mig_err}")

            from src.services.recruitment_migrations import migrate
            from src.services.notification_delivery import recover_interrupted
            from src.modules.courses.seed import ensure_marketplace_seed
            migrate(engine, SessionLocal)
            with SessionLocal() as notification_db:
                recover_interrupted(notification_db)
            with SessionLocal() as courses_db:
                ensure_marketplace_seed(courses_db)

            # NOTE (KG-SEC-001): Do NOT auto-seed a default admin user or log credentials.
            # Provision the initial admin explicitly via `python src/scripts/create_admin.py`.

            log.info("[DB] Tạo bảng và cấu trúc hoàn tất ✅")
            return
        except OperationalError as e:
            log.warning(f"[DB] Chưa sẵn sàng: {e.orig}. Thử lại sau {delay}s...")
            time.sleep(delay)

    log.error("[DB] Không thể kết nối MySQL sau nhiều lần thử!")


async def expire_old_jobs_cron():
    """Background Task: Chạy mỗi ngày một lần để ẩn (is_deleted=True) các tin đăng quá 30 ngày."""
    while True:
        try:
            from src.database import SessionLocal
            from src.models.job import JobPosting
            from datetime import date, timedelta
            db = SessionLocal()
            try:
                cutoff = date.today() - timedelta(days=30)
                affected = db.query(JobPosting).filter(
                    JobPosting.is_deleted == False,
                    JobPosting.id > 1000,  # Bảo vệ toàn bộ dữ liệu mẫu / market analysis jobs (IDs 1-1000)
                    JobPosting.posted_date != None,
                    JobPosting.posted_date < cutoff,
                ).update({"is_deleted": True})
                db.commit()
                if affected > 0:
                    log.info(f"[CRON] Đã tự động hết hạn và ẩn {affected} tin tuyển dụng đã đăng quá 30 ngày.")
            finally:
                db.close()
        except Exception as cron_err:
            log.warning(f"[CRON] Lỗi kiểm tra tin hết hạn: {cron_err}")
        # Chờ 24 giờ
        await asyncio.sleep(86400)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: validate production settings -> optional dev DDL/cron. Shutdown: cleanup."""
    from src.core.config import (
        is_production,
        parse_bool_env,
        validate_production_settings,
    )

    validate_production_settings()

    default_startup_writes = not is_production()
    startup_writes = parse_bool_env("APP_STARTUP_DB_WRITES", default=default_startup_writes)
    if startup_writes:
        wait_for_db_and_init()
    else:
        log.info("[DB] Startup read-only: bỏ qua DDL, seed và cron hết hạn tin.")
    enable_cron = parse_bool_env("ENABLE_EXPIRE_JOBS_CRON", default=startup_writes and not is_production())
    cron_task = asyncio.create_task(expire_old_jobs_cron()) if enable_cron else None
    yield
    if cron_task:
        cron_task.cancel()
    log.info("[API] Shutdown.")


from src.core.config import (
    get_allowed_origins,
    is_production,
    parse_bool_env,
)
from urllib.parse import urlparse

_enable_docs = parse_bool_env("ENABLE_API_DOCS", default=not is_production())

app = FastAPI(
    title="AI Skill Gap Detection API",
    description="API cho hệ thống phát hiện kỹ năng thiếu hụt – Cần Thơ 2026",
    version="1.0.0",
    docs_url="/docs" if _enable_docs else None,
    redoc_url="/redoc" if _enable_docs else None,
    openapi_url="/openapi.json" if _enable_docs else None,
    lifespan=lifespan,
)

# CORS: exact allowlist only (never allow_origin_regex wildcard with credentials)
ALLOWED_ORIGINS = get_allowed_origins()

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


_UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


@app.middleware("http")
async def security_and_csrf_middleware(request, call_next):
    """
    1. Enforce exact Origin/Referer check on all unsafe HTTP methods (POST/PUT/PATCH/DELETE).
    2. Require trusted Origin/Referer for cookie-authenticated unsafe requests in production.
    3. Attach baseline security headers and no-store on sensitive auth endpoints.
    """
    from fastapi.responses import JSONResponse

    allowed = set(get_allowed_origins())
    if request.method in _UNSAFE_METHODS:
        origin = (request.headers.get("origin") or "").strip().rstrip("/")
        if origin:
            if origin not in allowed:
                return JSONResponse(
                    status_code=403,
                    content={"detail": "Origin không nằm trong danh sách cho phép."},
                )
        else:
            has_cookie_auth = bool(request.cookies.get("access_token"))
            has_header_auth = bool(
                request.headers.get("authorization")
                or request.headers.get("x-crawler-ingest-token")
                or request.headers.get("x-ai-worker-token")
            )
            if has_cookie_auth and not has_header_auth and is_production():
                referer = (request.headers.get("referer") or "").strip()
                ref_origin = ""
                if referer:
                    p = urlparse(referer)
                    if p.scheme and p.netloc:
                        ref_origin = f"{p.scheme}://{p.netloc}"
                if ref_origin not in allowed:
                    return JSONResponse(
                        status_code=403,
                        content={"detail": "Thiếu Origin/Referer hợp lệ cho phiên đăng nhập cookie."},
                    )

    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.url.path.startswith("/api/auth/"):
        response.headers["Cache-Control"] = "no-store"
    return response

# Đăng ký các router theo Feature Modules
from src.modules.auth import router as auth  # noqa
from src.modules.jobs import router as jobs  # noqa
from src.modules.skills import router as skills  # noqa
from src.modules.surveys import router as surveys  # noqa
from src.modules.crawler import data_router as crawler_data, admin_router as crawler_admin  # noqa
from src.modules.courses import router as courses  # noqa
from src.modules.cv_analyzer import router as cv_analyzer  # noqa
from src.modules.insights import router as insights  # noqa
from src.modules.dashboard import router as dashboard  # noqa
from src.modules.recruitment import (  # noqa
    evidence_router as application_evidence,
    notifications_router as notifications,
    process_router as recruitment_process,
    quick_hire_router as quick_hire,
)

app.include_router(dashboard.router, prefix="/api/dashboard", tags=["Dashboard Analytics (Unified)"])
app.include_router(recruitment_process.router, prefix="/api", tags=["Tiến trình tuyển dụng — bản thử"])
app.include_router(notifications.router, prefix="/api", tags=["Thông báo tuyển dụng"])
app.include_router(quick_hire.router, prefix="/api", tags=["Tuyển dụng nhanh theo bộ lọc"])
app.include_router(application_evidence.router, prefix="/api", tags=["Đối chiếu CV có dẫn chứng"])
app.include_router(insights.router, prefix="/api/insights", tags=["AI Chatbox & Trend Insights"])

app.include_router(auth.router,         prefix="/api/auth",     tags=["Xác Thực (Authentication & RBAC)"])
app.include_router(jobs.router,         prefix="/api/jobs",     tags=["Tin Tuyển Dụng"])
app.include_router(skills.router,       prefix="/api/skills",   tags=["Kỹ Năng & Skill Gap"])
app.include_router(surveys.router,      prefix="/api/surveys",  tags=["Khảo Sát Sinh Viên"])
app.include_router(crawler_admin.router, prefix="/api/crawler", tags=["Admin Auto-Crawler & Lakehouse Ingestion"])
app.include_router(crawler_data.router, prefix="/api/crawler",  tags=["Dữ Liệu Cào"])
app.include_router(courses.router,      prefix="/api/courses",  tags=["Gợi Ý Khóa Học"])
app.include_router(courses.router,      prefix="/api/v1/courses", tags=["Gợi Ý Khóa Học (v1)"])
app.include_router(cv_analyzer.router,   prefix="/api/cv",       tags=["Phân Tích CV & Lộ Trình Học"])


@app.get("/", tags=["Health"])
def root():
    return {
        "service": "AI Skill Gap Detection API",
        "version": "1.0.0",
        "status": "running",
        "location": "Cần Thơ 2026",
    }


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "healthy"}


@app.get("/health/live", tags=["Health"])
def health_live():
    """Liveness probe: process is running."""
    return {"status": "alive"}


@app.get("/health/ready", tags=["Health"])
def health_ready():
    """Readiness probe: verifies MySQL connectivity."""
    from fastapi.responses import JSONResponse
    from sqlalchemy import text
    from src.database import engine

    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {"status": "ready", "database": "connected"}
    except Exception:
        return JSONResponse(
            status_code=503,
            content={"status": "not_ready", "database": "unavailable"},
        )


@app.get("/api/kpi", tags=["KPI Dashboard"])
def get_kpi(current_user: User = Depends(require_role(["admin"]))):
    """Trả về các chỉ số KPI tổng quan cho Dashboard (Yêu cầu quyền Admin)"""
    from src.database import SessionLocal
    from src.models.job import JobPosting
    from src.models.skill import SkillCatalog
    from src.models.survey import SurveyResponse
    from src.models.course import CourseRecommendation
    from datetime import datetime

    db = SessionLocal()
    try:
        total_jobs    = db.query(JobPosting).count()
        total_surveys = db.query(SurveyResponse).count()
        ai_classified = db.query(SkillCatalog).count()
        total_courses = db.query(CourseRecommendation).count()

        skills  = db.query(SkillCatalog).all()
        pos_skills = [s for s in skills if s.gap_pct and s.gap_pct > 0]
        avg_gap = round(sum(s.gap_pct for s in pos_skills) / len(pos_skills), 1) if pos_skills else 0

        return {
            "totalJobPostings":    total_jobs,
            "totalSurveyResponses":total_surveys,
            "avgSkillGap":         avg_gap,
            "aiClassifiedSkills":  ai_classified,
            "duplicatesRemoved":   186,
            "activeIndustries":    4,
            "coursesRecommended":  total_courses,
            "lastUpdated":         datetime.now().strftime("%d/%m/%Y - %H:%M"),
        }
    finally:
        db.close()
