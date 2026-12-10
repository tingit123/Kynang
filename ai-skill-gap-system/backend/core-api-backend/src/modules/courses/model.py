from sqlalchemy import Column, Integer, Float, String, ForeignKey, Boolean, Text
from src.database import Base, UnsignedInt

_MYSQL_UTF8MB4_ARGS = {
    "mysql_charset": "utf8mb4",
    "mysql_collate": "utf8mb4_unicode_ci",
}


class CourseRecommendation(Base):
    __tablename__ = "course_recommendations"

    id          = Column(Integer, primary_key=True, autoincrement=True)
    provider_id = Column(UnsignedInt, ForeignKey("users.user_id"), nullable=True)
    skill_id    = Column(Integer, ForeignKey("skill_catalog.id"), nullable=False)
    course_name = Column(String(300), nullable=False)
    platform    = Column(String(100))
    url         = Column(String(500))
    priority    = Column(Integer, default=1)
    status      = Column(String(50), default="pending", nullable=False)
    click_count = Column(Integer, default=0, nullable=False)
    is_deleted  = Column(Boolean, default=False, nullable=False)
    industry    = Column(String(50), nullable=True)
    outcomes    = Column(Text, nullable=True)
    skills_acquired = Column(Text, nullable=True)
    tools_acquired = Column(Text, nullable=True)
    created_at  = Column(String(50), nullable=True)


class CoursePlatformSetting(Base):
    """Platform-wide configuration for the AI Courses marketplace (commission rate, etc.)."""

    __tablename__ = "ai_course_settings"
    __table_args__ = _MYSQL_UTF8MB4_ARGS

    setting_key = Column(String(64), primary_key=True)
    value_float = Column(Float, nullable=False, default=15.0)
    note        = Column(String(255), nullable=True)
    updated_at  = Column(String(50), nullable=True)


class MarketplaceCourse(Base):
    """Seller-published AI course listed on the intermediary marketplace."""

    __tablename__ = "ai_marketplace_courses"
    __table_args__ = _MYSQL_UTF8MB4_ARGS

    id              = Column(Integer, primary_key=True, autoincrement=True)
    slug            = Column(String(100), unique=True, nullable=True, index=True)
    course_source   = Column(String(30), nullable=False, default="seller", index=True)
    seller_id       = Column(UnsignedInt, ForeignKey("users.user_id"), nullable=False, index=True)
    seller_name     = Column(String(150), nullable=False)
    seller_contact  = Column(String(255), nullable=True)
    title           = Column(String(300), nullable=False)
    subtitle        = Column(String(400), nullable=True)
    category        = Column(String(80), nullable=False, default="AI Cơ Bản")
    level           = Column(String(50), nullable=False, default="Cơ bản")
    format          = Column(String(80), nullable=False, default="Online Video + Thực hành")
    duration        = Column(String(80), nullable=False, default="12 giờ học")
    instructor      = Column(String(150), nullable=True)
    price           = Column(Integer, nullable=False, default=0)
    original_price  = Column(Integer, nullable=False, default=0)
    commission_rate = Column(Float, nullable=True)
    description     = Column(Text, nullable=True)
    outcomes_json   = Column(Text, nullable=True)
    skills_json     = Column(Text, nullable=True)
    tools_json      = Column(Text, nullable=True)
    syllabus_json   = Column(Text, nullable=True)
    quiz_json       = Column(Text, nullable=True)
    course_url      = Column(String(500), nullable=False)
    cover_badge     = Column(String(40), nullable=True)
    rating          = Column(Float, nullable=False, default=4.8)
    view_count      = Column(Integer, nullable=False, default=0)
    enroll_count    = Column(Integer, nullable=False, default=0)
    status          = Column(String(30), nullable=False, default="published", index=True)
    is_featured     = Column(Boolean, nullable=False, default=False)
    is_deleted      = Column(Boolean, nullable=False, default=False, index=True)
    created_at      = Column(String(50), nullable=True)
    updated_at      = Column(String(50), nullable=True)


class CourseOrder(Base):
    """Order/enrollment linking a learner to a marketplace course with commission split."""

    __tablename__ = "ai_course_orders"
    __table_args__ = _MYSQL_UTF8MB4_ARGS

    id                 = Column(Integer, primary_key=True, autoincrement=True)
    order_code         = Column(String(40), unique=True, nullable=False, index=True)
    course_id          = Column(Integer, ForeignKey("ai_marketplace_courses.id"), nullable=False, index=True)
    course_title       = Column(String(300), nullable=False)
    seller_id          = Column(UnsignedInt, ForeignKey("users.user_id"), nullable=False, index=True)
    buyer_user_id      = Column(UnsignedInt, ForeignKey("users.user_id"), nullable=True, index=True)
    buyer_name         = Column(String(150), nullable=False)
    buyer_email        = Column(String(200), nullable=False)
    buyer_phone        = Column(String(40), nullable=True)
    buyer_note         = Column(String(500), nullable=True)
    payment_method     = Column(String(40), nullable=False, default="platform_checkout")
    gross_amount       = Column(Integer, nullable=False, default=0)
    commission_rate    = Column(Float, nullable=False, default=15.0)
    commission_amount  = Column(Integer, nullable=False, default=0)
    seller_net_amount  = Column(Integer, nullable=False, default=0)
    status             = Column(String(30), nullable=False, default="completed")
    commission_settled = Column(Boolean, nullable=False, default=False)
    created_at         = Column(String(50), nullable=True)
