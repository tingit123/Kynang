"""
Router: Cổng Đơn Vị Đào Tạo (Course Provider Portal)
- GET  /api/provider/profile    : Đọc thông tin trung tâm (course_providers) & tài khoản cá nhân (users)
- PUT  /api/provider/profile    : Cập nhật chính chủ thông tin trung tâm & tài khoản cá nhân
- GET  /api/provider/analytics  : Thống kê thật từ MySQL (khóa học, lượt click, phân bổ kỹ năng & thiếu hụt thị trường)
"""
from typing import List, Optional
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from src.core.security import get_password_hash, require_role, verify_password
from src.database import get_db
from src.models.course import CourseRecommendation
from src.models.skill import SkillCatalog
from src.models.user import CourseProvider, User

router = APIRouter()

PROVIDER_ALLOWED_ROLES = ["course_provider", "provider", "admin"]


def _validate_optional_http_url(raw_url: Optional[str], field_label: str) -> Optional[str]:
    if raw_url is None:
        return None
    cleaned = raw_url.strip()
    if not cleaned:
        return ""
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{field_label} chứa ký tự không hợp lệ.",
        )
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc or parsed.username or parsed.password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{field_label} phải là URL http/https hợp lệ.",
        )
    return cleaned


class ProviderProfileOut(BaseModel):
    user_id: int
    email: str
    full_name: str
    role: str
    provider_id: Optional[int] = None
    provider_name: str
    website: str = ""
    description: str = ""
    logo_url: str = ""
    is_verified: bool = False


class ProviderProfileUpdate(BaseModel):
    provider_name: Optional[str] = Field(None, max_length=255)
    website: Optional[str] = Field(None, max_length=500)
    description: Optional[str] = Field(None, max_length=2000)
    logo_url: Optional[str] = Field(None, max_length=500)
    full_name: Optional[str] = Field(None, max_length=150)
    current_password: Optional[str] = Field(None, max_length=128)
    new_password: Optional[str] = Field(None, max_length=128)


class CourseClickItem(BaseModel):
    id: int
    course_name: str
    skill_name: str
    industry: str
    status: str
    click_count: int


class SkillDistributionItem(BaseModel):
    skill_name: str
    industry: str
    course_count: int
    total_clicks: int


class MarketSkillGapItem(BaseModel):
    skill_id: int
    skill_name: str
    industry: str
    demand_pct: float
    supply_pct: float
    gap_pct: float
    trend_pct: str
    has_my_course: bool


class ProviderAnalyticsOut(BaseModel):
    total_courses: int
    active_courses: int
    pending_courses: int
    total_clicks: int
    top_course: Optional[CourseClickItem] = None
    courses_breakdown: List[CourseClickItem]
    skill_distribution: List[SkillDistributionItem]
    market_skill_gaps: List[MarketSkillGapItem]


def _serialize_profile(user: User, cp: Optional[CourseProvider]) -> ProviderProfileOut:
    provider_name = (
        (cp.provider_name if cp and cp.provider_name else None)
        or user.company_name
        or user.full_name
        or "Đơn vị đào tạo"
    )
    website = (cp.website if cp and cp.website else "") or ""
    description = (
        (cp.description if cp and cp.description is not None else None)
        if cp
        else user.company_description
    ) or ""
    logo_url = user.company_logo_url or ""
    return ProviderProfileOut(
        user_id=user.id,
        email=user.email,
        full_name=user.full_name or "",
        role=str(user.role),
        provider_id=cp.provider_id if cp else None,
        provider_name=provider_name,
        website=website,
        description=description,
        logo_url=logo_url,
        is_verified=bool(cp.is_verified) if cp else False,
    )


@router.get("/profile", response_model=ProviderProfileOut)
def get_provider_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(PROVIDER_ALLOWED_ROLES)),
):
    """Đọc thông tin trung tâm đào tạo & hồ sơ cá nhân của chính tài khoản đang đăng nhập."""
    cp = db.query(CourseProvider).filter(CourseProvider.user_id == current_user.id).first()
    return _serialize_profile(current_user, cp)


@router.put("/profile", response_model=ProviderProfileOut)
def update_provider_profile(
    payload: ProviderProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(PROVIDER_ALLOWED_ROLES)),
):
    """Cập nhật chính chủ thông tin trung tâm (course_providers) và tài khoản cá nhân (users)."""
    user = db.query(User).filter(User.id == current_user.id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy người dùng.")

    cp = db.query(CourseProvider).filter(CourseProvider.user_id == user.id).first()

    # 1. Đổi mật khẩu (nếu có yêu cầu)
    if payload.new_password is not None and payload.new_password != "":
        if len(payload.new_password) < 8:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Mật khẩu mới phải có tối thiểu 8 ký tự.",
            )
        if not payload.current_password or not verify_password(payload.current_password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Mật khẩu hiện tại không chính xác.",
            )
        user.password_hash = get_password_hash(payload.new_password)

    # 2. Cập nhật họ tên người đại diện
    if payload.full_name is not None:
        cleaned_name = payload.full_name.strip()
        if not cleaned_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Họ và tên người đại diện không được để trống.",
            )
        user.full_name = cleaned_name

    # 3. Validate URLs
    validated_website = _validate_optional_http_url(payload.website, "Website trung tâm")
    validated_logo = _validate_optional_http_url(payload.logo_url, "Logo URL")

    # 4. Cập nhật thông tin trung tâm trong bảng course_providers (chính chủ user.id)
    if payload.provider_name is not None:
        new_prov_name = payload.provider_name.strip()
        if not new_prov_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tên trung tâm đào tạo không được để trống.",
            )
        conflict = (
            db.query(CourseProvider)
            .filter(CourseProvider.provider_name == new_prov_name, CourseProvider.user_id != user.id)
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Tên trung tâm đào tạo này đã được đăng ký bởi đơn vị khác.",
            )
    else:
        new_prov_name = None

    has_center_updates = any(
        val is not None for val in (new_prov_name, validated_website, payload.description, validated_logo)
    )

    if has_center_updates:
        if not cp:
            fallback_name = new_prov_name or user.company_name or f"{user.full_name or 'Provider'} Center #{user.id}"
            name_clash = (
                db.query(CourseProvider)
                .filter(CourseProvider.provider_name == fallback_name, CourseProvider.user_id != user.id)
                .first()
            )
            if name_clash:
                fallback_name = f"{fallback_name} ({user.id})"
            cp = CourseProvider(
                user_id=user.id,
                provider_name=fallback_name,
                website=validated_website or "",
                description=(payload.description.strip() if payload.description is not None else (user.company_description or "")),
                is_verified=False,
            )
            db.add(cp)
        else:
            if new_prov_name is not None:
                cp.provider_name = new_prov_name
            if validated_website is not None:
                cp.website = validated_website
            if payload.description is not None:
                cp.description = payload.description.strip()

        if new_prov_name is not None:
            user.company_name = new_prov_name
        elif cp and cp.provider_name:
            user.company_name = cp.provider_name

        if payload.description is not None:
            user.company_description = payload.description.strip()
        if validated_logo is not None:
            user.company_logo_url = validated_logo

    db.commit()
    db.refresh(user)
    if cp:
        db.refresh(cp)
    return _serialize_profile(user, cp)


@router.get("/analytics", response_model=ProviderAnalyticsOut)
def get_provider_analytics(
    industry: Optional[str] = Query(None, description="Lọc thiếu hụt kỹ năng theo ngành"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(PROVIDER_ALLOWED_ROLES)),
):
    """Thống kê thật từ MySQL: khóa học của đơn vị, tổng lượt click, phân bổ kỹ năng & thiếu hụt thị trường."""
    my_rows = (
        db.query(CourseRecommendation, SkillCatalog)
        .outerjoin(SkillCatalog, CourseRecommendation.skill_id == SkillCatalog.id)
        .filter(
            CourseRecommendation.provider_id == current_user.id,
            CourseRecommendation.is_deleted == False,
        )
        .all()
    )

    courses_breakdown: List[CourseClickItem] = []
    skill_agg: dict[str, dict] = {}
    my_skill_ids: set[int] = set()
    my_skill_names_lower: set[str] = set()

    active_courses = 0
    pending_courses = 0
    total_clicks = 0

    for c, sk in my_rows:
        sk_name = sk.skill_name if sk else "Chung"
        ind = c.industry or (sk.industry if sk and sk.industry else "IT")
        st = (c.status or "pending").lower()
        clicks = int(c.click_count or 0)

        if st in ("active", "approved"):
            active_courses += 1
        else:
            pending_courses += 1
        total_clicks += clicks

        if c.skill_id:
            my_skill_ids.add(c.skill_id)
        my_skill_names_lower.add(sk_name.lower())

        courses_breakdown.append(
            CourseClickItem(
                id=c.id,
                course_name=c.course_name,
                skill_name=sk_name,
                industry=ind,
                status=st,
                click_count=clicks,
            )
        )

        entry = skill_agg.setdefault(
            sk_name,
            {"skill_name": sk_name, "industry": ind, "course_count": 0, "total_clicks": 0},
        )
        entry["course_count"] += 1
        entry["total_clicks"] += clicks

    courses_breakdown.sort(key=lambda x: (-x.click_count, -x.id))
    top_course = courses_breakdown[0] if courses_breakdown else None

    skill_distribution = [
        SkillDistributionItem(**vals)
        for vals in sorted(skill_agg.values(), key=lambda v: (-v["total_clicks"], -v["course_count"]))
    ]

    sk_query = db.query(SkillCatalog)
    if industry and industry.lower() != "all":
        sk_query = sk_query.filter(SkillCatalog.industry.ilike(f"%{industry.strip()}%"))

    market_skills = (
        sk_query.order_by(SkillCatalog.gap_pct.desc(), SkillCatalog.demand_pct.desc())
        .limit(25)
        .all()
    )

    market_skill_gaps = [
        MarketSkillGapItem(
            skill_id=s.id,
            skill_name=s.skill_name,
            industry=s.industry or "IT",
            demand_pct=round(float(s.demand_pct or 0.0), 1),
            supply_pct=round(float(s.supply_pct or 0.0), 1),
            gap_pct=round(float(s.gap_pct or 0.0), 1),
            trend_pct=s.trend_pct or "",
            has_my_course=(s.id in my_skill_ids or s.skill_name.lower() in my_skill_names_lower),
        )
        for s in market_skills
    ]

    return ProviderAnalyticsOut(
        total_courses=len(courses_breakdown),
        active_courses=active_courses,
        pending_courses=pending_courses,
        total_clicks=total_clicks,
        top_course=top_course,
        courses_breakdown=courses_breakdown,
        skill_distribution=skill_distribution,
        market_skill_gaps=market_skill_gaps,
    )
