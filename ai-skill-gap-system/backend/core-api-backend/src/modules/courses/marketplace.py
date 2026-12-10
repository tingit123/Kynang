"""Marketplace & Commission Router for AI Courses (User, Seller, Admin synchronized)."""
import secrets
from typing import Optional, List
from datetime import datetime

from fastapi import APIRouter, Depends, Query, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from src.core.security import get_current_user, get_current_user_optional, require_role
from src.database import get_db
from src.models.user import User
from src.modules.courses.model import MarketplaceCourse, CourseOrder
from src.modules.courses.service import (
    aggregate_orders_summary,
    calculate_commission_split,
    dump_json_list,
    get_default_commission_rate,
    now_iso,
    serialize_course_order,
    serialize_marketplace_course,
    set_default_commission_rate,
)
from src.modules.courses.validation import validate_external_url

marketplace_router = APIRouter()

VALID_STATUSES = {"published", "draft", "paused"}
VALID_COURSE_SOURCES = {"platform", "seller"}
VALID_ORDER_STATUSES = {"completed", "pending", "cancelled", "refunded"}
VALID_PAYMENT_METHODS = {"free_enroll", "bank_transfer", "zalopay_qr", "platform_checkout"}


class SyllabusModuleIn(BaseModel):
    module: Optional[str] = None
    week: Optional[str] = None
    title: str
    duration: Optional[str] = ""
    lessons: List[str] = Field(default_factory=list)
    lectures: List[str] = Field(default_factory=list)
    deliverable: Optional[str] = ""
    lab: Optional[str] = ""
    lab_system_prompt: Optional[str] = ""
    lab_user_input: Optional[str] = ""


class QuizQuestionIn(BaseModel):
    q: str
    options: List[str] = Field(default_factory=list)
    correct: int = 0
    explain: Optional[str] = ""


class MarketplaceCourseIn(BaseModel):
    course_source: Optional[str] = Field(default="seller", max_length=30)
    title: str = Field(..., min_length=3, max_length=300)
    subtitle: Optional[str] = Field(default="", max_length=400)
    category: str = Field(default="AI Cơ Bản", max_length=80)
    level: str = Field(default="Cơ bản", max_length=50)
    format: str = Field(default="Online Video + Thực hành", max_length=80)
    duration: str = Field(default="10 giờ học", max_length=80)
    instructor: Optional[str] = Field(default=None, max_length=150)
    seller_name: Optional[str] = Field(default=None, max_length=150)
    seller_contact: Optional[str] = Field(default=None, max_length=255)
    seller_id: Optional[int] = None
    price: int = Field(default=0, ge=0, le=200_000_000)
    original_price: int = Field(default=0, ge=0, le=200_000_000)
    commission_rate: Optional[float] = Field(default=None, ge=0.0, le=50.0)
    description: Optional[str] = ""
    outcomes: List[str] = Field(default_factory=list)
    skills: List[str] = Field(default_factory=list)
    tools: List[str] = Field(default_factory=list)
    syllabus: List[SyllabusModuleIn] = Field(default_factory=list)
    quiz: List[QuizQuestionIn] = Field(default_factory=list)
    course_url: Optional[str] = None
    cover_badge: Optional[str] = Field(default="", max_length=40)
    status: str = "published"
    is_featured: Optional[bool] = False


class MarketplaceCourseUpdateIn(BaseModel):
    course_source: Optional[str] = Field(default=None, max_length=30)
    title: Optional[str] = Field(default=None, min_length=3, max_length=300)
    subtitle: Optional[str] = Field(default=None, max_length=400)
    category: Optional[str] = Field(default=None, max_length=80)
    level: Optional[str] = Field(default=None, max_length=50)
    format: Optional[str] = Field(default=None, max_length=80)
    duration: Optional[str] = Field(default=None, max_length=80)
    instructor: Optional[str] = Field(default=None, max_length=150)
    seller_name: Optional[str] = Field(default=None, max_length=150)
    seller_contact: Optional[str] = Field(default=None, max_length=255)
    price: Optional[int] = Field(default=None, ge=0, le=200_000_000)
    original_price: Optional[int] = Field(default=None, ge=0, le=200_000_000)
    commission_rate: Optional[float] = Field(default=None, ge=0.0, le=50.0)
    clear_custom_commission: bool = False
    description: Optional[str] = None
    outcomes: Optional[List[str]] = None
    skills: Optional[List[str]] = None
    tools: Optional[List[str]] = None
    syllabus: Optional[List[SyllabusModuleIn]] = None
    quiz: Optional[List[QuizQuestionIn]] = None
    course_url: Optional[str] = None
    cover_badge: Optional[str] = Field(default=None, max_length=40)
    status: Optional[str] = None
    is_featured: Optional[bool] = None


class OrderCreateIn(BaseModel):
    buyer_name: Optional[str] = Field(default=None, max_length=150)
    buyer_email: Optional[str] = Field(default=None, max_length=200)
    buyer_phone: Optional[str] = Field(default="", max_length=40)
    buyer_note: Optional[str] = Field(default="", max_length=500)
    payment_method: str = "platform_checkout"


class PlatformSettingIn(BaseModel):
    default_commission_rate: float = Field(..., ge=0.0, le=50.0)
    note: Optional[str] = Field(default=None, max_length=255)


class OrderSettleIn(BaseModel):
    commission_settled: Optional[bool] = None
    status: Optional[str] = None


def _normalized_role(user: Optional[User]) -> str:
    if not user:
        return "guest"
    raw = user.role.value if hasattr(user.role, "value") else str(user.role or "")
    return raw.lower().replace("userrole.", "").strip()


def _validate_status(raw_status: str) -> str:
    cleaned = (raw_status or "published").strip().lower()
    if cleaned not in VALID_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Trạng thái khóa học không hợp lệ. Chỉ chấp nhận: {', '.join(sorted(VALID_STATUSES))}.",
        )
    return cleaned


def _get_course_or_404(db: Session, id_or_slug: str) -> MarketplaceCourse:
    query = db.query(MarketplaceCourse).filter(MarketplaceCourse.is_deleted == False)
    if str(id_or_slug).isdigit():
        course = query.filter(MarketplaceCourse.id == int(id_or_slug)).first()
    else:
        course = query.filter(MarketplaceCourse.slug == str(id_or_slug).strip()).first()
    if course is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy khóa học AI.")
    return course


def _assert_course_owner_or_admin(course: MarketplaceCourse, user: User) -> None:
    role = _normalized_role(user)
    if role == "admin":
        return
    if int(course.seller_id) != int(user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền chỉnh sửa hoặc xóa khóa học của người bán khác.",
        )


def _user_enrolled_ids(db: Session, user: Optional[User]) -> set[int]:
    if not user:
        return set()
    rows = (
        db.query(CourseOrder.course_id)
        .filter(
            CourseOrder.buyer_user_id == user.id,
            CourseOrder.status.notin_(["cancelled", "refunded"]),
        )
        .all()
    )
    return {int(row[0]) for row in rows}


def _apply_course_updates(
    course: MarketplaceCourse,
    payload: MarketplaceCourseUpdateIn,
    *,
    allow_admin_fields: bool,
) -> None:
    if payload.title is not None:
        course.title = payload.title.strip()
    if payload.subtitle is not None:
        course.subtitle = payload.subtitle.strip()
    if payload.category is not None:
        course.category = payload.category.strip() or "AI Cơ Bản"
    if payload.level is not None:
        course.level = payload.level.strip() or "Cơ bản"
    if payload.format is not None:
        course.format = payload.format.strip() or "Online Video + Thực hành"
    if payload.duration is not None:
        course.duration = payload.duration.strip() or "10 giờ học"
    if payload.instructor is not None:
        course.instructor = payload.instructor.strip() or course.seller_name
    if payload.seller_name is not None and payload.seller_name.strip():
        course.seller_name = payload.seller_name.strip()
    if payload.seller_contact is not None:
        course.seller_contact = payload.seller_contact.strip()
    if payload.price is not None:
        course.price = int(payload.price)
    if payload.original_price is not None:
        course.original_price = int(payload.original_price)
    if payload.description is not None:
        course.description = payload.description.strip()
    if payload.outcomes is not None:
        course.outcomes_json = dump_json_list([x.strip() for x in payload.outcomes if x and x.strip()])
    if payload.skills is not None:
        course.skills_json = dump_json_list([x.strip() for x in payload.skills if x and x.strip()])
    if payload.tools is not None:
        course.tools_json = dump_json_list([x.strip() for x in payload.tools if x and x.strip()])
    if payload.syllabus is not None:
        course.syllabus_json = dump_json_list([m.model_dump() for m in payload.syllabus])
    if payload.quiz is not None:
        course.quiz_json = dump_json_list([q.model_dump() for q in payload.quiz])
    if payload.course_url is not None:
        course.course_url = validate_external_url(payload.course_url)
    if payload.cover_badge is not None:
        course.cover_badge = payload.cover_badge.strip()
    if payload.status is not None:
        course.status = _validate_status(payload.status)

    if allow_admin_fields:
        if payload.course_source is not None and payload.course_source.strip().lower() in VALID_COURSE_SOURCES:
            course.course_source = payload.course_source.strip().lower()
        if payload.clear_custom_commission:
            course.commission_rate = None
        elif payload.commission_rate is not None:
            course.commission_rate = round(float(payload.commission_rate), 2)
        if payload.is_featured is not None:
            course.is_featured = bool(payload.is_featured)

    course.updated_at = now_iso()


def _create_course_record(
    db: Session,
    payload: MarketplaceCourseIn,
    *,
    owner_user: User,
    allow_admin_fields: bool,
    force_source: Optional[str] = None,
) -> MarketplaceCourse:
    cleaned_status = _validate_status(payload.status)
    raw_source = (force_source or payload.course_source or "seller").strip().lower()
    course_source = raw_source if raw_source in VALID_COURSE_SOURCES else "seller"
    validated_url = validate_external_url(
        payload.course_url,
        default_url="https://skilllens.local/classroom" if course_source == "platform" else "https://coursera.org",
    )
    default_seller_name = (
        (payload.seller_name or "").strip()
        or ("Skill Lens Lab Academy" if course_source == "platform" else "")
        or owner_user.company_name
        or owner_user.full_name
        or owner_user.email
    )
    default_contact = (payload.seller_contact or "").strip() or owner_user.email
    ts = now_iso()

    course = MarketplaceCourse(
        slug=f"course-{secrets.token_hex(4)}",
        course_source=course_source,
        seller_id=owner_user.id,
        seller_name=default_seller_name,
        seller_contact=default_contact,
        title=payload.title.strip(),
        subtitle=(payload.subtitle or "").strip(),
        category=(payload.category or "AI Cơ Bản").strip(),
        level=(payload.level or "Cơ bản").strip(),
        format=(payload.format or ("Học tương tác trên Web" if course_source == "platform" else "Online Video + Thực hành")).strip(),
        duration=(payload.duration or "10 giờ học").strip(),
        instructor=(payload.instructor or default_seller_name).strip(),
        price=int(payload.price),
        original_price=int(payload.original_price or 0),
        commission_rate=(
            round(float(payload.commission_rate), 2)
            if allow_admin_fields and payload.commission_rate is not None
            else None
        ),
        description=(payload.description or "").strip(),
        outcomes_json=dump_json_list([x.strip() for x in payload.outcomes if x and x.strip()]),
        skills_json=dump_json_list([x.strip() for x in payload.skills if x and x.strip()]),
        tools_json=dump_json_list([x.strip() for x in payload.tools if x and x.strip()]),
        syllabus_json=dump_json_list([m.model_dump() for m in payload.syllabus]),
        quiz_json=dump_json_list([q.model_dump() for q in payload.quiz]),
        course_url=validated_url,
        cover_badge=(payload.cover_badge or "").strip(),
        rating=4.9,
        view_count=0,
        enroll_count=0,
        status=cleaned_status,
        is_featured=bool(payload.is_featured) if allow_admin_fields else False,
        is_deleted=False,
        created_at=ts,
        updated_at=ts,
    )
    db.add(course)
    db.commit()
    db.refresh(course)
    return course


def _seller_names_map(courses: list[MarketplaceCourse]) -> dict[int, str]:
    mapping: dict[int, str] = {}
    for c in courses:
        mapping[int(c.seller_id)] = c.seller_name
    return mapping


# ══════════════════════════════════════════════════════════════════════
# 1. PUBLIC & LEARNER MARKETPLACE ENDPOINTS
# ══════════════════════════════════════════════════════════════════════

@marketplace_router.get("/marketplace")
def list_marketplace_courses(
    q: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    level: Optional[str] = Query(None),
    price_type: Optional[str] = Query("all"),
    course_source: Optional[str] = Query("all"),
    sort: Optional[str] = Query("featured"),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """Public learner catalog displaying both Platform self-designed and Seller courses."""
    query = db.query(MarketplaceCourse).filter(
        MarketplaceCourse.is_deleted == False,
        MarketplaceCourse.status == "published",
    )

    src_key = (course_source or "all").strip().lower()
    if src_key in VALID_COURSE_SOURCES:
        query = query.filter(MarketplaceCourse.course_source == src_key)

    if q and q.strip():
        kw = f"%{q.strip()}%"
        query = query.filter(
            or_(
                MarketplaceCourse.title.ilike(kw),
                MarketplaceCourse.subtitle.ilike(kw),
                MarketplaceCourse.seller_name.ilike(kw),
                MarketplaceCourse.skills_json.ilike(kw),
                MarketplaceCourse.tools_json.ilike(kw),
                MarketplaceCourse.category.ilike(kw),
            )
        )

    if category and category.strip() and category.strip().lower() not in ("all", "tất cả"):
        query = query.filter(MarketplaceCourse.category == category.strip())

    if level and level.strip() and level.strip().lower() not in ("all", "tất cả"):
        query = query.filter(MarketplaceCourse.level == level.strip())

    pt = (price_type or "all").strip().lower()
    if pt == "free":
        query = query.filter(MarketplaceCourse.price == 0)
    elif pt == "paid":
        query = query.filter(MarketplaceCourse.price > 0)

    sort_key = (sort or "featured").strip().lower()
    if sort_key == "popular":
        query = query.order_by(MarketplaceCourse.enroll_count.desc(), MarketplaceCourse.id.asc())
    elif sort_key == "newest":
        query = query.order_by(MarketplaceCourse.id.desc())
    elif sort_key == "price_asc":
        query = query.order_by(MarketplaceCourse.price.asc(), MarketplaceCourse.id.asc())
    elif sort_key == "price_desc":
        query = query.order_by(MarketplaceCourse.price.desc(), MarketplaceCourse.id.asc())
    else:
        query = query.order_by(
            MarketplaceCourse.is_featured.desc(),
            MarketplaceCourse.enroll_count.desc(),
            MarketplaceCourse.id.asc(),
        )

    courses = query.all()
    all_published = (
        db.query(MarketplaceCourse.category, MarketplaceCourse.course_source)
        .filter(MarketplaceCourse.is_deleted == False, MarketplaceCourse.status == "published")
        .all()
    )
    categories = sorted({row[0] for row in all_published if row[0]})
    platform_count = sum(1 for row in all_published if (row[1] or "seller") == "platform")
    seller_count = sum(1 for row in all_published if (row[1] or "seller") == "seller")

    default_rate = get_default_commission_rate(db)
    enrolled_ids = _user_enrolled_ids(db, current_user)

    items = [
        serialize_marketplace_course(c, default_rate, enrolled_ids=enrolled_ids)
        for c in courses
    ]
    return {
        "items": items,
        "total": len(items),
        "all_published_total": len(all_published),
        "platform_count": platform_count,
        "seller_count": seller_count,
        "categories": categories,
        "enrolled_count": len(enrolled_ids),
    }


@marketplace_router.get("/marketplace/{id_or_slug}")
def get_marketplace_course_detail(
    id_or_slug: str,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """Fetch full course detail by numeric ID or slug and increment view counter."""
    course = _get_course_or_404(db, id_or_slug)
    role = _normalized_role(current_user)
    is_owner_or_admin = bool(
        current_user and (role == "admin" or int(course.seller_id) == int(current_user.id))
    )
    if course.status != "published" and not is_owner_or_admin:
        raise HTTPException(status_code=404, detail="Khóa học hiện không mở công khai.")

    course.view_count = int(course.view_count or 0) + 1
    db.commit()
    db.refresh(course)

    default_rate = get_default_commission_rate(db)
    enrolled_ids = _user_enrolled_ids(db, current_user)
    return serialize_marketplace_course(
        course,
        default_rate,
        enrolled_ids=enrolled_ids,
        include_commission=is_owner_or_admin,
    )


@marketplace_router.post("/marketplace/{course_id}/orders", status_code=status.HTTP_201_CREATED)
def create_marketplace_order(
    course_id: int,
    payload: OrderCreateIn,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """Enroll/purchase a published AI course and record platform commission split."""
    course = _get_course_or_404(db, str(course_id))
    if course.status != "published":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Khóa học này đang tạm ngưng hoặc chưa được mở bán.",
        )

    buyer_name = (payload.buyer_name or (current_user.full_name if current_user else "") or "").strip()
    buyer_email = (payload.buyer_email or (current_user.email if current_user else "") or "").strip()
    if not buyer_name or len(buyer_name) < 2:
        raise HTTPException(status_code=400, detail="Vui lòng nhập họ tên người học hợp lệ.")
    if not buyer_email or "@" not in buyer_email:
        raise HTTPException(status_code=400, detail="Vui lòng nhập email nhận tài liệu hợp lệ.")

    if current_user is not None:
        existing_order = (
            db.query(CourseOrder)
            .filter(
                CourseOrder.course_id == course.id,
                CourseOrder.buyer_user_id == current_user.id,
                CourseOrder.status.notin_(["cancelled", "refunded"]),
            )
            .first()
        )
        if existing_order is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Bạn đã đăng ký khóa học này rồi.",
            )

    method = (payload.payment_method or "platform_checkout").strip().lower()
    if course.price == 0:
        method = "free_enroll"
    elif method not in VALID_PAYMENT_METHODS:
        method = "platform_checkout"

    default_rate = get_default_commission_rate(db)
    effective_rate = (
        float(course.commission_rate)
        if course.commission_rate is not None
        else float(default_rate)
    )
    commission_amount, seller_net_amount = calculate_commission_split(course.price, effective_rate)

    date_part = datetime.utcnow().strftime("%Y%m%d")
    order_code = f"KAI-{date_part}-{secrets.token_hex(3).upper()}"

    order = CourseOrder(
        order_code=order_code,
        course_id=course.id,
        course_title=course.title,
        seller_id=course.seller_id,
        buyer_user_id=current_user.id if current_user else None,
        buyer_name=buyer_name,
        buyer_email=buyer_email,
        buyer_phone=(payload.buyer_phone or "").strip(),
        buyer_note=(payload.buyer_note or "").strip(),
        payment_method=method,
        gross_amount=int(course.price),
        commission_rate=round(effective_rate, 2),
        commission_amount=commission_amount,
        seller_net_amount=seller_net_amount,
        status="completed",
        commission_settled=(int(course.price) == 0),
        created_at=now_iso(),
    )
    db.add(order)
    course.enroll_count = int(course.enroll_count or 0) + 1
    course.updated_at = now_iso()
    db.commit()
    db.refresh(order)

    result = serialize_course_order(order, seller_name=course.seller_name)
    result["course_url"] = course.course_url
    result["seller_contact"] = course.seller_contact or ""
    return result


@marketplace_router.get("/orders/my")
def list_my_course_orders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List courses purchased or enrolled by the currently authenticated learner."""
    orders = (
        db.query(CourseOrder)
        .filter(CourseOrder.buyer_user_id == current_user.id)
        .order_by(CourseOrder.id.desc())
        .all()
    )
    course_ids = [o.course_id for o in orders]
    courses_by_id: dict[int, MarketplaceCourse] = {}
    if course_ids:
        rows = db.query(MarketplaceCourse).filter(MarketplaceCourse.id.in_(course_ids)).all()
        courses_by_id = {c.id: c for c in rows}

    items = []
    for o in orders:
        c = courses_by_id.get(o.course_id)
        entry = serialize_course_order(o, seller_name=c.seller_name if c else "")
        entry["course_url"] = c.course_url if c else ""
        entry["seller_contact"] = c.seller_contact if c else ""
        entry["category"] = c.category if c else ""
        entry["level"] = c.level if c else ""
        entry["duration"] = c.duration if c else ""
        items.append(entry)

    return {"items": items, "total": len(items)}


# ══════════════════════════════════════════════════════════════════════
# 2. COURSE SELLER CONSOLE ENDPOINTS
# ══════════════════════════════════════════════════════════════════════

@marketplace_router.get("/seller/dashboard")
def get_seller_dashboard(
    seller_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["course_provider", "provider", "admin"])),
):
    """Seller management console: own courses, buyer orders, and commission deductions."""
    role = _normalized_role(current_user)
    target_seller_id = (
        int(seller_id) if (role == "admin" and seller_id is not None) else int(current_user.id)
    )

    courses = (
        db.query(MarketplaceCourse)
        .filter(
            MarketplaceCourse.is_deleted == False,
            MarketplaceCourse.seller_id == target_seller_id,
        )
        .order_by(MarketplaceCourse.id.desc())
        .all()
    )
    orders = (
        db.query(CourseOrder)
        .filter(CourseOrder.seller_id == target_seller_id)
        .order_by(CourseOrder.id.desc())
        .all()
    )

    default_rate = get_default_commission_rate(db)
    seller_names = _seller_names_map(courses)
    seller_names.setdefault(target_seller_id, current_user.company_name or current_user.full_name or current_user.email)
    agg = aggregate_orders_summary(orders, seller_names)

    return {
        "seller_id": target_seller_id,
        "default_commission_rate": default_rate,
        "stats": {
            "total_courses": len(courses),
            "published_courses": sum(1 for c in courses if c.status == "published"),
            "draft_courses": sum(1 for c in courses if c.status == "draft"),
            "paused_courses": sum(1 for c in courses if c.status == "paused"),
            "total_views": sum(int(c.view_count or 0) for c in courses),
            "total_enrollments": sum(int(c.enroll_count or 0) for c in courses),
            "total_orders": agg["completed_orders"],
            "gross_revenue": agg["total_gross"],
            "platform_commission": agg["total_commission"],
            "net_revenue": agg["total_seller_net"],
            "settled_commission": agg["settled_commission"],
            "unsettled_commission": agg["unsettled_commission"],
        },
        "courses": [
            serialize_marketplace_course(
                c,
                default_rate,
                order_stats=agg["per_course"],
                include_commission=True,
            )
            for c in courses
        ],
        "orders": [
            serialize_course_order(o, seller_name=seller_names.get(o.seller_id, ""))
            for o in orders
        ],
    }


@marketplace_router.post("/seller/courses", status_code=status.HTTP_201_CREATED)
def seller_create_course(
    payload: MarketplaceCourseIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["course_provider", "provider", "admin"])),
):
    """Seller creates and immediately publishes/drafts a course with full control."""
    course = _create_course_record(
        db,
        payload,
        owner_user=current_user,
        allow_admin_fields=(_normalized_role(current_user) == "admin"),
        force_source="seller",
    )
    default_rate = get_default_commission_rate(db)
    return serialize_marketplace_course(course, default_rate, include_commission=True)


@marketplace_router.put("/seller/courses/{course_id}")
def seller_update_course(
    course_id: int,
    payload: MarketplaceCourseUpdateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["course_provider", "provider", "admin"])),
):
    """Seller updates any field of their own course (price, status, syllabus, contact, URL)."""
    course = _get_course_or_404(db, str(course_id))
    _assert_course_owner_or_admin(course, current_user)
    _apply_course_updates(
        course,
        payload,
        allow_admin_fields=(_normalized_role(current_user) == "admin"),
    )
    db.commit()
    db.refresh(course)

    default_rate = get_default_commission_rate(db)
    return serialize_marketplace_course(course, default_rate, include_commission=True)


@marketplace_router.delete("/seller/courses/{course_id}")
def seller_delete_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["course_provider", "provider", "admin"])),
):
    """Seller soft-deletes their own course."""
    course = _get_course_or_404(db, str(course_id))
    _assert_course_owner_or_admin(course, current_user)
    course.is_deleted = True
    course.updated_at = now_iso()
    db.commit()
    return {"message": "Đã xóa khóa học thành công.", "id": course.id}


# ══════════════════════════════════════════════════════════════════════
# 3. ADMIN SYNCHRONIZATION & COMMISSION MANAGEMENT ENDPOINTS
# ══════════════════════════════════════════════════════════════════════

@marketplace_router.get("/admin/overview")
def admin_courses_overview(
    q: Optional[str] = Query(None),
    seller_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    course_source: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"])),
):
    """Full synchronized overview for Admin: all sellers, all courses, orders & commission ledger."""
    course_query = db.query(MarketplaceCourse).filter(MarketplaceCourse.is_deleted == False)
    if course_source and course_source.strip().lower() in VALID_COURSE_SOURCES:
        course_query = course_query.filter(MarketplaceCourse.course_source == course_source.strip().lower())
    if q and q.strip():
        kw = f"%{q.strip()}%"
        course_query = course_query.filter(
            or_(
                MarketplaceCourse.title.ilike(kw),
                MarketplaceCourse.seller_name.ilike(kw),
                MarketplaceCourse.category.ilike(kw),
            )
        )
    if seller_id is not None:
        course_query = course_query.filter(MarketplaceCourse.seller_id == seller_id)
    if status_filter and status_filter.strip().lower() not in ("all", ""):
        course_query = course_query.filter(MarketplaceCourse.status == status_filter.strip().lower())

    courses = course_query.order_by(MarketplaceCourse.id.desc()).all()
    all_courses = db.query(MarketplaceCourse).filter(MarketplaceCourse.is_deleted == False).all()
    all_orders = db.query(CourseOrder).order_by(CourseOrder.id.desc()).all()

    seller_users = (
        db.query(User)
        .filter(
            User.is_deleted == False,
            User.role.in_(["course_provider", "provider"]),
        )
        .order_by(User.id.asc())
        .all()
    )
    seller_names = {u.id: (u.company_name or u.full_name or u.email) for u in seller_users}
    for c in all_courses:
        seller_names.setdefault(int(c.seller_id), c.seller_name)

    agg = aggregate_orders_summary(all_orders, seller_names)
    default_rate = get_default_commission_rate(db)

    seller_course_counts: dict[int, int] = {}
    for c in all_courses:
        seller_course_counts[int(c.seller_id)] = seller_course_counts.get(int(c.seller_id), 0) + 1

    breakdown_by_id = {row["seller_id"]: row for row in agg["per_seller"]}
    for sid, c_count in seller_course_counts.items():
        if sid not in breakdown_by_id:
            breakdown_by_id[sid] = {
                "seller_id": sid,
                "seller_name": seller_names.get(sid, f"Seller #{sid}"),
                "orders": 0,
                "gross_revenue": 0,
                "commission_amount": 0,
                "seller_net_revenue": 0,
                "settled_commission": 0,
                "unsettled_commission": 0,
                "course_count": c_count,
            }
        else:
            breakdown_by_id[sid]["course_count"] = c_count
    seller_breakdown = sorted(
        breakdown_by_id.values(),
        key=lambda x: (x["gross_revenue"], x.get("course_count", 0)),
        reverse=True,
    )

    return {
        "default_commission_rate": default_rate,
        "stats": {
            "total_courses": len(all_courses),
            "published_courses": sum(1 for c in all_courses if c.status == "published"),
            "platform_courses": sum(1 for c in all_courses if (c.course_source or "seller") == "platform"),
            "seller_courses": sum(1 for c in all_courses if (c.course_source or "seller") == "seller"),
            "active_sellers": len(seller_course_counts),
            "total_orders": agg["completed_orders"],
            "total_gross": agg["total_gross"],
            "total_commission": agg["total_commission"],
            "total_seller_net": agg["total_seller_net"],
            "settled_commission": agg["settled_commission"],
            "unsettled_commission": agg["unsettled_commission"],
        },
        "courses": [
            serialize_marketplace_course(
                c,
                default_rate,
                order_stats=agg["per_course"],
                include_commission=True,
            )
            for c in courses
        ],
        "orders": [
            serialize_course_order(o, seller_name=seller_names.get(o.seller_id, ""))
            for o in all_orders
        ],
        "seller_breakdown": seller_breakdown,
        "sellers": [
            {
                "id": u.id,
                "name": u.company_name or u.full_name or u.email,
                "email": u.email,
                "course_count": seller_course_counts.get(u.id, 0),
            }
            for u in seller_users
        ],
    }


@marketplace_router.put("/admin/settings")
def admin_update_commission_setting(
    payload: PlatformSettingIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"])),
):
    """Admin configures default platform commission rate (%)."""
    updated_rate = set_default_commission_rate(db, payload.default_commission_rate, payload.note)
    return {
        "default_commission_rate": updated_rate,
        "message": f"Đã cập nhật tỷ lệ hoa hồng mặc định thành {updated_rate}%.",
    }


@marketplace_router.post("/admin/courses", status_code=status.HTTP_201_CREATED)
def admin_create_course(
    payload: MarketplaceCourseIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"])),
):
    """Admin creates a course (optionally assigning it to an existing seller_id)."""
    owner_user = current_user
    if payload.seller_id is not None:
        found = db.query(User).filter(User.id == payload.seller_id, User.is_deleted == False).first()
        if found is None:
            raise HTTPException(status_code=404, detail="Không tìm thấy người bán được chọn.")
        owner_user = found

    course = _create_course_record(db, payload, owner_user=owner_user, allow_admin_fields=True)
    default_rate = get_default_commission_rate(db)
    return serialize_marketplace_course(course, default_rate, include_commission=True)


@marketplace_router.put("/admin/courses/{course_id}")
def admin_update_course(
    course_id: int,
    payload: MarketplaceCourseUpdateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"])),
):
    """Admin updates any marketplace course, custom commission rate, featured flag, or status."""
    course = _get_course_or_404(db, str(course_id))
    _apply_course_updates(course, payload, allow_admin_fields=True)
    db.commit()
    db.refresh(course)

    default_rate = get_default_commission_rate(db)
    return serialize_marketplace_course(course, default_rate, include_commission=True)


@marketplace_router.delete("/admin/courses/{course_id}")
def admin_delete_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"])),
):
    """Admin soft-deletes any marketplace course."""
    course = _get_course_or_404(db, str(course_id))
    course.is_deleted = True
    course.updated_at = now_iso()
    db.commit()
    return {"message": "Admin đã xóa khóa học.", "id": course.id}


@marketplace_router.put("/admin/orders/{order_id}/settle")
def admin_settle_order_commission(
    order_id: int,
    payload: OrderSettleIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"])),
):
    """Admin updates commission settlement flag or status for a marketplace order."""
    order = db.query(CourseOrder).filter(CourseOrder.id == order_id).first()
    if order is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng khóa học.")

    if payload.commission_settled is not None:
        order.commission_settled = bool(payload.commission_settled)
    if payload.status is not None:
        cleaned = payload.status.strip().lower()
        if cleaned not in VALID_ORDER_STATUSES:
            raise HTTPException(status_code=400, detail="Trạng thái đơn hàng không hợp lệ.")
        order.status = cleaned

    db.commit()
    db.refresh(order)
    return serialize_course_order(order)
