from sqlalchemy import Column, Integer, String, Text, Date, Boolean, Enum, TIMESTAMP, ForeignKey, LargeBinary, UniqueConstraint
from sqlalchemy.dialects.mysql import MEDIUMBLOB
from sqlalchemy.orm import deferred
from sqlalchemy.sql import func
from src.database import Base, UnsignedInt


class JobPosting(Base):
    __tablename__ = "job_postings"

    id               = Column(Integer, primary_key=True, autoincrement=True)
    employer_id      = Column(UnsignedInt, ForeignKey("users.user_id"), nullable=True)
    source_3nf_job_id = Column(Integer, unique=True, nullable=True, index=True)
    title            = Column(String(300), nullable=False)
    company          = Column(String(200), nullable=False)
    location         = Column(String(100), nullable=True)
    industry         = Column(String(100), nullable=True)
    description      = Column(Text)
    salary_min       = Column(Integer)
    salary_max       = Column(Integer)
    posted_date      = Column(Date)
    source_url       = Column(String(500))
    source_platform  = Column(String(50))
    ai_classified    = Column(Boolean, default=False)
    is_deleted       = Column(Boolean, default=False, nullable=False)
    duplicate_hash   = Column(String(64))
    duplicate_group  = Column(Integer)
    created_at       = Column(TIMESTAMP, server_default=func.now())


class JobApplication(Base):
    __tablename__ = "job_applications"

    id               = Column(Integer, primary_key=True, autoincrement=True)
    job_id           = Column(Integer, ForeignKey("job_postings.id"), nullable=False)
    candidate_id     = Column(UnsignedInt, ForeignKey("users.user_id"), nullable=False)
    cv_snapshot_text = Column(Text, nullable=True)
    cv_original_text = Column(Text, nullable=True)
    cv_original_filename = Column(String(255), nullable=True)
    cv_original_blob = deferred(Column(LargeBinary().with_variant(MEDIUMBLOB(), "mysql"), nullable=True))
    cv_original_mime = Column(String(80), nullable=True)
    # Quick-hire adds internal "selected"; VARCHAR accepts it without ENUM migration.
    status           = Column(String(50), default="applied", nullable=False)
    applied_at       = Column(TIMESTAMP, server_default=func.now())
