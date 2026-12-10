"""Shared business logic for AI Course Marketplace & Commission accounting."""
import json
from datetime import datetime
from typing import Optional, Iterable

from sqlalchemy.orm import Session

from src.modules.courses.model import (
    CoursePlatformSetting,
    MarketplaceCourse,
    CourseOrder,
)

DEFAULT_COMMISSION_RATE = 15.0
COMMISSION_SETTING_KEY = "default_commission_rate"


def now_iso() -> str:
    return datetime.utcnow().isoformat()


def get_default_commission_rate(db: Session) -> float:
    setting = (
        db.query(CoursePlatformSetting)
        .filter(CoursePlatformSetting.setting_key == COMMISSION_SETTING_KEY)
        .first()
    )
    if setting is None:
        return DEFAULT_COMMISSION_RATE
    return float(max(0.0, min(50.0, setting.value_float)))


def set_default_commission_rate(db: Session, rate: float, note: Optional[str] = None) -> float:
    clamped = round(float(max(0.0, min(50.0, rate))), 2)
    setting = (
        db.query(CoursePlatformSetting)
        .filter(CoursePlatformSetting.setting_key == COMMISSION_SETTING_KEY)
        .first()
    )
    if setting is None:
        setting = CoursePlatformSetting(
            setting_key=COMMISSION_SETTING_KEY,
            value_float=clamped,
            note=note or "Tỷ lệ hoa hồng mặc định của sàn trên mỗi khóa học bán được (%)",
            updated_at=now_iso(),
        )
        db.add(setting)
    else:
        setting.value_float = clamped
        if note is not None:
            setting.note = note
        setting.updated_at = now_iso()
    db.commit()
    db.refresh(setting)
    return float(setting.value_float)


def calculate_commission_split(gross_amount: int, effective_rate: float) -> tuple[int, int]:
    """Return exact integer VND (commission_amount, seller_net_amount) summing to gross_amount."""
    gross = max(0, int(gross_amount or 0))
    if gross == 0:
        return 0, 0
    rate = float(max(0.0, min(50.0, effective_rate)))
    commission = int(round(gross * rate / 100.0))
    commission = min(gross, max(0, commission))
    seller_net = gross - commission
    return commission, seller_net


def safe_json_list(raw: Optional[str]) -> list:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, list) else []
    except (TypeError, ValueError):
        return []


def dump_json_list(items: Optional[Iterable]) -> str:
    return json.dumps(list(items or []), ensure_ascii=False)


def serialize_marketplace_course(
    course: MarketplaceCourse,
    default_rate: float,
    *,
    enrolled_ids: Optional[set[int]] = None,
    order_stats: Optional[dict] = None,
    include_commission: bool = False,
) -> dict:
    effective_rate = (
        float(course.commission_rate)
        if course.commission_rate is not None
        else float(default_rate)
    )
    stats = (order_stats or {}).get(course.id, {})
    is_free = (course.price or 0) <= 0
    discount_percent = 0
    if not is_free and (course.original_price or 0) > (course.price or 0):
        discount_percent = int(round((1 - (course.price / course.original_price)) * 100))

    payload = {
        "id": course.id,
        "slug": course.slug,
        "course_source": (course.course_source or "seller").strip().lower(),
        "seller_id": course.seller_id,
        "seller_name": course.seller_name,
        "seller_contact": course.seller_contact,
        "title": course.title,
        "subtitle": course.subtitle or "",
        "category": course.category,
        "level": course.level,
        "format": course.format,
        "duration": course.duration,
        "instructor": course.instructor or course.seller_name,
        "price": int(course.price or 0),
        "original_price": int(course.original_price or 0),
        "is_free": is_free,
        "discount_percent": discount_percent,
        "description": course.description or "",
        "outcomes": safe_json_list(course.outcomes_json),
        "skills": safe_json_list(course.skills_json),
        "tools": safe_json_list(course.tools_json),
        "syllabus": safe_json_list(course.syllabus_json),
        "quiz": safe_json_list(course.quiz_json),
        "course_url": course.course_url,
        "cover_badge": course.cover_badge or ("MIỄN PHÍ" if is_free else ""),
        "rating": round(float(course.rating or 4.8), 1),
        "view_count": int(course.view_count or 0),
        "enroll_count": int(course.enroll_count or 0),
        "status": course.status,
        "is_featured": bool(course.is_featured),
        "is_enrolled": course.id in (enrolled_ids or set()),
        "created_at": course.created_at,
        "updated_at": course.updated_at,
    }
    if include_commission:
        payload.update(
            {
                "commission_rate": course.commission_rate,
                "effective_commission_rate": round(effective_rate, 2),
                "total_orders": int(stats.get("orders", 0)),
                "gross_revenue": int(stats.get("gross", 0)),
                "commission_amount": int(stats.get("commission", 0)),
                "seller_net_revenue": int(stats.get("net", 0)),
            }
        )
    return payload


def serialize_course_order(order: CourseOrder, seller_name: Optional[str] = None) -> dict:
    return {
        "id": order.id,
        "order_code": order.order_code,
        "course_id": order.course_id,
        "course_title": order.course_title,
        "seller_id": order.seller_id,
        "seller_name": seller_name or "",
        "buyer_user_id": order.buyer_user_id,
        "buyer_name": order.buyer_name,
        "buyer_email": order.buyer_email,
        "buyer_phone": order.buyer_phone or "",
        "buyer_note": order.buyer_note or "",
        "payment_method": order.payment_method,
        "gross_amount": int(order.gross_amount or 0),
        "commission_rate": round(float(order.commission_rate or 0.0), 2),
        "commission_amount": int(order.commission_amount or 0),
        "seller_net_amount": int(order.seller_net_amount or 0),
        "status": order.status,
        "commission_settled": bool(order.commission_settled),
        "created_at": order.created_at,
    }


def aggregate_orders_summary(orders: list[CourseOrder], seller_names: dict[int, str]) -> dict:
    """Compute platform GMV, total commission, settled/unsettled splits, and per-course/seller maps."""
    per_course: dict[int, dict] = {}
    per_seller: dict[int, dict] = {}
    total_gross = 0
    total_commission = 0
    total_seller_net = 0
    settled_commission = 0
    unsettled_commission = 0
    completed_orders = 0

    for order in orders:
        if order.status == "cancelled" or order.status == "refunded":
            continue
        completed_orders += 1
        gross = int(order.gross_amount or 0)
        comm = int(order.commission_amount or 0)
        net = int(order.seller_net_amount or 0)
        total_gross += gross
        total_commission += comm
        total_seller_net += net
        if order.commission_settled:
            settled_commission += comm
        else:
            unsettled_commission += comm

        c_entry = per_course.setdefault(
            order.course_id,
            {"orders": 0, "gross": 0, "commission": 0, "net": 0},
        )
        c_entry["orders"] += 1
        c_entry["gross"] += gross
        c_entry["commission"] += comm
        c_entry["net"] += net

        s_entry = per_seller.setdefault(
            order.seller_id,
            {
                "seller_id": order.seller_id,
                "seller_name": seller_names.get(order.seller_id, f"Seller #{order.seller_id}"),
                "orders": 0,
                "gross_revenue": 0,
                "commission_amount": 0,
                "seller_net_revenue": 0,
                "settled_commission": 0,
                "unsettled_commission": 0,
            },
        )
        s_entry["orders"] += 1
        s_entry["gross_revenue"] += gross
        s_entry["commission_amount"] += comm
        s_entry["seller_net_revenue"] += net
        if order.commission_settled:
            s_entry["settled_commission"] += comm
        else:
            s_entry["unsettled_commission"] += comm

    return {
        "completed_orders": completed_orders,
        "total_gross": total_gross,
        "total_commission": total_commission,
        "total_seller_net": total_seller_net,
        "settled_commission": settled_commission,
        "unsettled_commission": unsettled_commission,
        "per_course": per_course,
        "per_seller": sorted(per_seller.values(), key=lambda x: x["gross_revenue"], reverse=True),
    }
