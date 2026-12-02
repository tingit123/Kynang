"""Opt-in, create-only, idempotent synthetic recruitment seed for `skillgap_db` via SQLAlchemy ORM.

Usage inside `core-api` container:
    docker compose exec core-api python -m src.scripts.seed_demo_recruitment

Safety & ownership guarantees:
- Writes ONLY to existing OLTP business tables in `skillgap_db` via ORM models
  (never reads from `survey_responses`, `skill_intelligence`, crawler tables, or dumps;
  never uses real people's PII).
- Opt-in only (never runs automatically on startup).
- Dedicated synthetic employer account (`hr.mekong@example.com`, RFC 2606 safe domain)
  so existing employer accounts (e.g. `employer@skillgap.com`) are never modified or
  polluted with synthetic postings.
- Strict create-only policy:
  * Never mutates `full_name`, `email`, `role`, `company_name`, or `description` of any
    existing `User`, `Company`, `Employer`, `Worker`, or `CourseProvider`.
  * If a synthetic candidate email already exists in `users` WITHOUT a verified existing
    `JobApplication` linked to a `JobPosting` whose `(source_platform, duplicate_hash)`
    belongs to this seed, the script treats it as a regular/external user account,
    records a conflict skip, and does NOT modify the user or attach any application.
  * Never overwrites existing `JobPosting`, `FilterProfile`, `JobApplication`, or
    `AnalysisRun` records.
- Uses internal `source_platform = "synthetic_seed"` + deterministic `duplicate_hash`
  for ownership tracking and RFC 2606 `@example.com` emails, keeping UI clean and realistic.
"""
import hashlib
import json
from datetime import date, datetime

from src.core.security import get_password_hash
from src.database import SessionLocal
from src.models.evidence import AnalysisRun
from src.models.job import JobApplication, JobPosting
from src.models.quick_hire import FilterProfile
from src.models.skill import ExtractedSkill
from src.models.user import Company, Employer, User
from src.routers.application_evidence import persist_analysis
from src.services.evidence_matcher import digest

SEED_SOURCE_PLATFORM = "synthetic_seed"
SEED_EMPLOYER_EMAIL = "hr.mekong@example.com"
SEED_EMPLOYER_PASSWORD = "employer123"
SEED_EMPLOYER_NAME = "Trần Hoàng Nam"
SEED_EMPLOYER_PHONE = "02923888668"

COMPANY_NAME = "Công ty Cổ phần Giải pháp Công nghệ Số Mekong"
COMPANY_DESC = (
    "Doanh nghiệp phát triển nền tảng phần mềm quản trị, thương mại điện tử và giải pháp "
    "chuyển đổi số cho doanh nghiệp vừa và nhỏ tại khu vực Đồng bằng sông Cửu Long."
)

SYNTHETIC_JOBS = [
    {
        "slug": "synthetic_seed_v2_it_python_backend",
        "title": "Kỹ Sư Phát Triển Backend Python (FastAPI / SQL)",
        "industry": "IT",
        "location": "Cần Thơ (Hybrid)",
        "salary_min": 16000000,
        "salary_max": 28000000,
        "description": (
            "MÔ TẢ CÔNG VIỆC\n"
            "- Thiết kế, xây dựng và tối ưu hệ thống REST API hiệu năng cao bằng Python và FastAPI.\n"
            "- Thiết kế lược đồ cơ sở dữ liệu quan hệ, tối ưu truy vấn SQL phục vụ báo cáo thời gian thực.\n"
            "- Đóng gói dịch vụ bằng Docker, phối hợp triển khai CI/CD và quản lý mã nguồn theo quy trình Git.\n\n"
            "YÊU CẦU ỨNG VIÊN\n"
            "- Từ 1 đến 3 năm kinh nghiệm phát triển ứng dụng web backend với Python.\n"
            "- Thành thạo FastAPI, REST API, SQL và làm việc nhóm tốt qua Git.\n"
            "- Có kinh nghiệm triển khai container bằng Docker là lợi thế.\n\n"
            "QUYỀN LỢI\n"
            "- Lương 16 – 28 triệu VNĐ/tháng, xét tăng lương 2 lần/năm, thưởng tháng 13.\n"
            "- Bảo hiểm đầy đủ, phụ cấp ăn trưa và làm việc linh hoạt Hybrid."
        ),
        "skills": ["Python", "FastAPI", "Docker", "SQL", "Git", "REST API"],
        "candidates": [
            {
                "full_name": "Lý Minh Quân",
                "email": "ly.minh.quan@example.com",
                "headline": "Backend Developer (3 năm kinh nghiệm)",
                "education": "Cử nhân Kỹ thuật Phần mềm — Đại học Cần Thơ (2019–2023)",
                "experience": [
                    "2024 – Nay | Kỹ sư Backend Python tại Công ty Phần mềm Tây Đô: Xây dựng 18 dịch vụ REST API bằng Python và FastAPI phục vụ hơn 40.000 người dùng/tháng; tối ưu truy vấn SQL giảm 45% thời gian phản hồi.",
                    "2023 – 2024 | Lập trình viên Backend tại Trung tâm Chuyển đổi Số Hậu Giang: Đóng gói hệ thống bằng Docker Compose và chuẩn hóa quy trình review mã nguồn trên Git.",
                ],
                "skills": ["Python", "FastAPI", "Docker", "SQL", "Git", "REST API"],
            },
            {
                "full_name": "Vũ Thảo Vy",
                "email": "vu.thao.vy@example.com",
                "headline": "Junior Python Developer (1,5 năm kinh nghiệm)",
                "education": "Cử nhân Công nghệ Thông tin — Đại học FPT Cần Thơ (2020–2024)",
                "experience": [
                    "2024 – Nay | Lập trình viên Python tại Công ty Thương mại Điện tử An Giang: Phát triển các endpoint REST API bằng Python, viết truy vấn SQL tổng hợp đơn hàng và quản lý phiên bản bằng Git.",
                ],
                "skills": ["Python", "SQL", "Git", "REST API"],
            },
            {
                "full_name": "Phạm Quốc Bảo",
                "email": "pham.quoc.bao@example.com",
                "headline": "Fresher Software Engineer (6 tháng thực tập)",
                "education": "Cao đẳng Ứng dụng Phần mềm — Cao đẳng Kinh tế - Kỹ thuật Cần Thơ (2022–2025)",
                "experience": [
                    "2025 | Thực tập sinh Lập trình tại Xưởng Phần mềm Ninh Kiều: Viết script xử lý dữ liệu bằng Python và phối hợp nhóm quản lý mã nguồn qua Git.",
                ],
                "skills": ["Python", "Git"],
            },
        ],
    },
    {
        "slug": "synthetic_seed_v2_econ_financial_analyst",
        "title": "Chuyên Viên Phân Tích Tài Chính Doanh Nghiệp (Financial Analyst)",
        "industry": "Kinh tế",
        "location": "Cần Thơ",
        "salary_min": 18000000,
        "salary_max": 26000000,
        "description": (
            "MÔ TẢ CÔNG VIỆC\n"
            "- Thực hiện phân tích báo cáo tài chính (Financial Analysis), đánh giá hiệu quả kinh doanh theo quý và năm.\n"
            "- Xây dựng mô hình dự báo dòng tiền (Cash Flow Modeling) và ngân sách vận hành cho các đơn vị thành viên.\n"
            "- Tổng hợp dữ liệu lớn trên Excel, trực quan hóa chỉ số quản trị (Data Analysis) và thuyết trình trước Ban Giám đốc.\n\n"
            "YÊU CẦU ỨNG VIÊN\n"
            "- Tốt nghiệp Đại học chuyên ngành Tài chính, Kế toán hoặc Kiểm toán; từ 2 năm kinh nghiệm.\n"
            "- Thành thạo Financial Analysis, Cash Flow Modeling, Excel nâng cao và đọc hiểu tài liệu English chuyên ngành.\n"
            "- Tư duy phân tích nhạy bén, kỹ năng Problem Solving tốt.\n\n"
            "QUYỀN LỢI\n"
            "- Thu nhập 18 – 26 triệu VNĐ/tháng, thưởng KPI quý và hỗ trợ chi phí học chứng chỉ CFA/ACCA."
        ),
        "skills": ["Financial Analysis", "Cash Flow Modeling", "Excel", "Data Analysis", "English", "Problem Solving"],
        "candidates": [
            {
                "full_name": "Lê Thị Thu Trang",
                "email": "le.thu.trang@example.com",
                "headline": "Chuyên viên Phân tích Tài chính (3 năm kinh nghiệm)",
                "education": "Cử nhân Tài chính - Ngân hàng — Đại học FPT Cần Thơ (2019–2023)",
                "experience": [
                    "2023 – Nay | Chuyên viên Tài chính tại Công ty Nông sản Xuất khẩu Cửu Long: Phụ trách Financial Analysis hàng tháng, lập Cash Flow Modeling cho 4 nhà máy trên Excel, thực hiện Data Analysis chi phí vốn và viết báo cáo song ngữ English gửi đối tác.",
                ],
                "skills": ["Financial Analysis", "Cash Flow Modeling", "Excel", "Data Analysis", "English"],
            },
            {
                "full_name": "Phan Gia Hưng",
                "email": "phan.gia.hung@example.com",
                "headline": "Kế toán Tổng hợp kiêm Phân tích Số liệu (2 năm kinh nghiệm)",
                "education": "Cử nhân Kế toán — Đại học Cần Thơ (2020–2024)",
                "experience": [
                    "2024 – Nay | Kế toán viên tại Doanh nghiệp Phân phối Thực phẩm Vĩnh Long: Lập báo cáo Financial Analysis định kỳ, xử lý bảng tính Excel và triển khai Data Analysis doanh thu theo kênh bán hàng.",
                ],
                "skills": ["Financial Analysis", "Excel", "Data Analysis"],
            },
            {
                "full_name": "Võ Ngọc Hân",
                "email": "vo.ngoc.han@example.com",
                "headline": "Nhân viên Hỗ trợ Kế hoạch Kinh doanh (1 năm kinh nghiệm)",
                "education": "Cử nhân Quản trị Kinh doanh — Đại học Nam Cần Thơ (2021–2025)",
                "experience": [
                    "2025 | Trợ lý Kinh doanh tại Công ty Thương mại Sóc Trăng: Tổng hợp số liệu bán hàng bằng Excel và phối hợp xử lý các vướng mắc công nợ với kỹ năng Problem Solving tốt.",
                ],
                "skills": ["Excel", "Problem Solving"],
            },
        ],
    },
    {
        "slug": "synthetic_seed_v2_log_supply_chain",
        "title": "Chuyên Viên Kế Hoạch Chuỗi Cung Ứng (Supply Chain Planner)",
        "industry": "Logistics",
        "location": "Cần Thơ / Hồ Chí Minh",
        "salary_min": 14000000,
        "salary_max": 24000000,
        "description": (
            "MÔ TẢ CÔNG VIỆC\n"
            "- Lập kế hoạch điều phối hàng hóa và tồn kho (Supply Chain Management) giữa kho trung tâm và các chi nhánh.\n"
            "- Xây dựng mô hình dự báo nhu cầu (Demand Forecasting) dựa trên lịch sử bán hàng và mùa vụ.\n"
            "- Vận hành dữ liệu đặt hàng trên hệ thống ERP / SAP, tổng hợp báo cáo Data Analysis trên Excel.\n\n"
            "YÊU CẦU ỨNG VIÊN\n"
            "- Từ 1 đến 3 năm kinh nghiệm trong lĩnh vực Logistics, thu mua hoặc kế hoạch cung ứng.\n"
            "- Am hiểu Supply Chain Management, Demand Forecasting, sử dụng thành thạo ERP / SAP và Excel.\n"
            "- Kỹ năng giao tiếp (Communication) rõ ràng với nhà cung cấp và bộ phận kho vận.\n\n"
            "QUYỀN LỢI\n"
            "- Lương 14 – 24 triệu VNĐ/tháng, phụ cấp đi lại, bảo hiểm sức khỏe và lộ trình lên Trưởng nhóm Kế hoạch."
        ),
        "skills": ["Supply Chain Management", "Demand Forecasting", "Data Analysis", "ERP / SAP", "Excel", "Communication"],
        "candidates": [
            {
                "full_name": "Dương Gia Uyên",
                "email": "duong.gia.uyen@example.com",
                "headline": "Chuyên viên Kế hoạch Cung ứng (3 năm kinh nghiệm)",
                "education": "Cử nhân Logistics và Quản lý Chuỗi cung ứng — Đại học Nam Cần Thơ (2019–2023)",
                "experience": [
                    "2023 – Nay | Supply Chain Planner tại Công ty Vận tải Thủy bộ Cái Cui: Điều hành Supply Chain Management cho 120 mã hàng, thực hiện Demand Forecasting hàng tháng trên ERP / SAP kết hợp Data Analysis bằng Excel giúp giảm 18% hàng tồn chậm luân chuyển.",
                ],
                "skills": ["Supply Chain Management", "Demand Forecasting", "Data Analysis", "ERP / SAP", "Excel"],
            },
            {
                "full_name": "Đỗ Xuân Hải",
                "email": "do.xuan.hai@example.com",
                "headline": "Nhân viên Điều phối Kho vận (2 năm kinh nghiệm)",
                "education": "Cử nhân Kinh doanh Quốc tế — Đại học FPT Cần Thơ (2020–2024)",
                "experience": [
                    "2024 – Nay | Điều phối viên Logistics tại Trung tâm Giao nhận Trà Nóc: Tham gia Supply Chain Management tuyến miền Tây, theo dõi lịch xe bằng Excel và giữ Communication xuyên suốt với nhà xe và khách hàng.",
                ],
                "skills": ["Supply Chain Management", "Excel", "Communication"],
            },
            {
                "full_name": "Nguyễn Anh Kiệt",
                "email": "nguyen.anh.kiet@example.com",
                "headline": "Nhân viên Chứng từ Kho (1 năm kinh nghiệm)",
                "education": "Cử nhân Kinh tế Vận tải — Đại học Kỹ thuật - Công nghệ Cần Thơ (2021–2025)",
                "experience": [
                    "2025 | Nhân viên Chứng từ tại Cảng Bình Minh: Nhập liệu phiếu xuất nhập kho trên Excel và phối hợp Communication với đội hiện trường.",
                ],
                "skills": ["Excel", "Communication"],
            },
        ],
    },
    {
        "slug": "synthetic_seed_v2_tour_front_office",
        "title": "Quản Lý Sảnh & Tiền Sảnh Khách Sạn (Duty Manager / Front Office)",
        "industry": "Du lịch",
        "location": "Cần Thơ",
        "salary_min": 13000000,
        "salary_max": 22000000,
        "description": (
            "MÔ TẢ CÔNG VIỆC\n"
            "- Điều phối hoạt động hằng ngày của bộ phận Lễ tân và Tiền sảnh (Hotel Management) tại khách sạn 4 sao.\n"
            "- Đảm bảo tiêu chuẩn chăm sóc khách hàng (Customer Service), tiếp nhận và giải quyết khiếu nại (Customer Complaint Handling) kịp thời.\n"
            "- Đào tạo nhân sự ca trực (Leadership), phối hợp nhịp nhàng giữa các bộ phận Buồng phòng – Nhà hàng (Teamwork).\n\n"
            "YÊU CẦU ỨNG VIÊN\n"
            "- Tốt nghiệp chuyên ngành Quản trị Khách sạn / Du lịch; từ 2 năm kinh nghiệm ở vị trí Giám sát hoặc Quản lý Tiền sảnh.\n"
            "- Giao tiếp English lưu loát với khách quốc tế, thành thạo Customer Service và Customer Complaint Handling.\n\n"
            "QUYỀN LỢI\n"
            "- Lương 13 – 22 triệu VNĐ/tháng + phí phục vụ (Service Charge), hỗ trợ bữa ăn theo ca và đồng phục."
        ),
        "skills": ["Customer Service", "Hotel Management", "English", "Leadership", "Customer Complaint Handling", "Teamwork"],
        "candidates": [
            {
                "full_name": "Hồ Minh Xuân",
                "email": "ho.minh.xuan@example.com",
                "headline": "Giám sát Tiền sảnh Khách sạn 4 sao (4 năm kinh nghiệm)",
                "education": "Cử nhân Quản trị Khách sạn — Đại học Nam Cần Thơ (2018–2022)",
                "experience": [
                    "2022 – Nay | Front Office Supervisor tại Khách sạn Bến Ninh Kiều: Điều hành ca trực Hotel Management với 12 nhân viên (Leadership), trực tiếp xử lý Customer Complaint Handling cho khách đoàn quốc tế bằng English, duy trì điểm hài lòng Customer Service 4.8/5 nhờ Teamwork chặt chẽ với bộ phận Buồng phòng.",
                ],
                "skills": ["Customer Service", "Hotel Management", "English", "Leadership", "Customer Complaint Handling", "Teamwork"],
            },
            {
                "full_name": "Đỗ Phương Nhi",
                "email": "do.phuong.nhi@example.com",
                "headline": "Chuyên viên Lễ tân Khách sạn (2 năm kinh nghiệm)",
                "education": "Cử nhân Quản trị Dịch vụ Du lịch và Lữ hành — Đại học Cần Thơ (2020–2024)",
                "experience": [
                    "2024 – Nay | Nhân viên Tiền sảnh tại Khu nghỉ dưỡng Cồn Ấu: Thực hiện quy trình nhận/trả phòng trong Hotel Management, chăm sóc khách hàng (Customer Service) bằng English và phối hợp Teamwork cùng bộ phận đặt phòng.",
                ],
                "skills": ["Customer Service", "Hotel Management", "English", "Teamwork"],
            },
            {
                "full_name": "Bùi Gia Phúc",
                "email": "bui.gia.phuc@example.com",
                "headline": "Nhân viên Chăm sóc Khách hàng Nhà hàng (1 năm kinh nghiệm)",
                "education": "Cao đẳng Quản trị Nhà hàng — Cao đẳng Du lịch Cần Thơ (2022–2025)",
                "experience": [
                    "2025 | Nhân viên Phục vụ tại Nhà hàng Sông Hậu: Đón tiếp khách, đảm bảo trải nghiệm Customer Service chu đáo và giữ tinh thần Teamwork tốt trong các buổi tiệc đông khách.",
                ],
                "skills": ["Customer Service", "Teamwork"],
            },
        ],
    },
]


def _hash_slug(slug: str) -> str:
    return hashlib.md5(slug.encode("utf-8")).hexdigest()


SEED_JOB_HASHES = frozenset(_hash_slug(spec["slug"]) for spec in SYNTHETIC_JOBS)


def _build_cv_text(cand: dict, job_title: str) -> str:
    exp_lines = "\n".join(f"- {line}" for line in cand["experience"])
    skill_lines = "\n".join(f"• {sk}: Áp dụng trực tiếp trong công việc thực tế." for sk in cand["skills"])
    return (
        f"HỌ VÀ TÊN: {cand['full_name']}\n"
        f"Chức danh: {cand['headline']}\n"
        f"Email: {cand['email']}\n"
        f"Vị trí ứng tuyển: {job_title}\n\n"
        f"HỌC VẤN\n"
        f"- {cand['education']}\n\n"
        f"KINH NGHIỆM LÀM VIỆC\n"
        f"{exp_lines}\n\n"
        f"KỸ NĂNG CHUYÊN MÔN\n"
        f"{skill_lines}\n"
    )


def _is_verified_seed_employer(db, user: User) -> bool:
    """Confirm an existing employer account is strictly owned by this seed via a linked seed JobPosting."""
    if user.role != "employer":
        return False
    linked = (
        db.query(JobPosting.id)
        .filter(
            JobPosting.employer_id == user.id,
            JobPosting.source_platform == SEED_SOURCE_PLATFORM,
            JobPosting.duplicate_hash.in_(list(SEED_JOB_HASHES)),
        )
        .first()
    )
    return linked is not None


def _is_verified_seed_candidate(db, user: User) -> bool:
    """Confirm an existing user is strictly owned by this seed via a linked seed JobApplication."""
    if user.role != "candidate":
        return False
    linked = (
        db.query(JobApplication.id)
        .join(JobPosting, JobPosting.id == JobApplication.job_id)
        .filter(
            JobApplication.candidate_id == user.id,
            JobPosting.source_platform == SEED_SOURCE_PLATFORM,
            JobPosting.duplicate_hash.in_(list(SEED_JOB_HASHES)),
        )
        .first()
    )
    return linked is not None


def seed_demo_recruitment(db=None) -> dict:
    owns_session = db is None
    db = db or SessionLocal()
    stats = {
        "seed_employer_email": SEED_EMPLOYER_EMAIL,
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
    }
    try:
        pw_cache: dict[str, str] = {}

        def _pw(raw: str) -> str:
            if raw not in pw_cache:
                pw_cache[raw] = get_password_hash(raw)
            return pw_cache[raw]

        # 1. Dedicated synthetic employer account (create-only; stop if email exists without verified seed ownership)
        emp_user = db.query(User).filter_by(email=SEED_EMPLOYER_EMAIL).first()
        if emp_user:
            if not _is_verified_seed_employer(db, emp_user):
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

        # Create-only Company & Employer profile for the dedicated seed employer
        company = db.query(Company).filter_by(employer_id=emp_user.id).first()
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

        # 2. Create-only synthetic JPs, FilterProfiles, Candidates, Applications, Evidence Runs
        for spec in SYNTHETIC_JOBS:
            target_hash = _hash_slug(spec["slug"])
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
                    company=COMPANY_NAME,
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

            existing_skills = {
                row.skill_name.lower() for row in db.query(ExtractedSkill).filter_by(job_id=job.id).all()
            }
            for sk in spec["skills"]:
                if sk.lower() not in existing_skills:
                    db.add(ExtractedSkill(job_id=job.id, skill_name=sk, skill_category=spec["industry"], confidence=0.95))

            items = [{"label": sk, "kind": "skill", "level": "nice"} for sk in spec["skills"]]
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

            for cand in spec["candidates"]:
                u = db.query(User).filter_by(email=cand["email"]).first()
                if u:
                    if not _is_verified_seed_candidate(db, u):
                        # Pre-existing / regular user with colliding email: NEVER mutate or attach application!
                        stats["users_conflict_skipped"] += 1
                        continue
                    stats["users_existing"] += 1
                else:
                    u = User(
                        email=cand["email"],
                        password_hash=_pw("123456"),
                        full_name=cand["full_name"],
                        role="candidate",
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
                    cv_text = _build_cv_text(cand, job.title)
                    cv_filename = f"CV_{cand['email'].split('@')[0].replace('.', '_')}.txt"
                    app = JobApplication(
                        job_id=job.id,
                        candidate_id=u.id,
                        cv_snapshot_text=cv_text,
                        cv_original_text=cv_text,
                        cv_original_filename=cv_filename,
                        cv_original_mime="text/plain",
                        status="applied",
                        applied_at=datetime.utcnow(),
                    )
                    db.add(app)
                    db.flush()
                    stats["applications_created"] += 1

                cv_hash = digest(app.cv_snapshot_text or "")

                # (a) Quick Hire evidence run (scoped by filter_profile_hash)
                existing_qh_run = (
                    db.query(AnalysisRun)
                    .filter_by(
                        application_id=app.id,
                        filter_profile_hash=profile.profile_hash,
                        cv_hash=cv_hash,
                    )
                    .first()
                )
                if existing_qh_run:
                    stats["quick_hire_runs_existing"] += 1
                else:
                    persist_analysis(db, app, requirements, profile.profile_hash)
                    stats["quick_hire_runs_created"] += 1

                # (b) Candidate-tab job-level evidence run (filter_profile_hash IS NULL)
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

        db.commit()
        return stats
    except Exception:
        db.rollback()
        raise
    finally:
        if owns_session:
            db.close()


if __name__ == "__main__":
    result = seed_demo_recruitment()
    print(json.dumps(result, ensure_ascii=False, indent=2))
