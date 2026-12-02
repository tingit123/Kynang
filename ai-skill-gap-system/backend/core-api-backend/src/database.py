"""
Database connection – SQLAlchemy + MySQL
"""
import os
from sqlalchemy import create_engine, Integer
from sqlalchemy.dialects.mysql import INTEGER as MYSQL_INTEGER
from sqlalchemy.orm import sessionmaker, declarative_base

# Matches `INT UNSIGNED` PKs in unified `skill_intelligence` on MySQL while remaining SQLite-compatible in tests.
UnsignedInt = Integer().with_variant(MYSQL_INTEGER(unsigned=True), "mysql")

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = os.getenv("DB_PORT", "3306")
DB_NAME = os.getenv("DB_NAME", "skill_intelligence")
DB_USER = os.getenv("DB_USER", "skillgap_user")
DB_PASS = os.getenv("DB_PASS", "skillgap_pass")

DATABASE_URL = f"mysql+pymysql://{DB_USER}:{DB_PASS}@{DB_HOST}:{DB_PORT}/{DB_NAME}?charset=utf8mb4"

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=300,
    connect_args={"connect_timeout": 10},
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """Dependency injection cho FastAPI routes"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
