"""
Database connection – SQLAlchemy + MySQL
"""
import os
from sqlalchemy import create_engine, Integer
from sqlalchemy.dialects.mysql import INTEGER as MYSQL_INTEGER
from sqlalchemy.engine import URL
from sqlalchemy.orm import sessionmaker, declarative_base

# Matches `INT UNSIGNED` PKs in unified `skill_intelligence` on MySQL while remaining SQLite-compatible in tests.
UnsignedInt = Integer().with_variant(MYSQL_INTEGER(unsigned=True), "mysql")

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_NAME = os.getenv("DB_NAME", "skill_intelligence")
DB_USER = os.getenv("DB_USER", "skillgap_user")
DB_PASS = os.getenv("DB_PASS", "skillgap_pass")

DATABASE_URL = URL.create(
    drivername="mysql+pymysql",
    username=DB_USER,
    password=DB_PASS,
    host=DB_HOST,
    port=DB_PORT,
    database=DB_NAME,
    query={"charset": "utf8mb4"},
)

DB_POOL_SIZE = int(os.getenv("DB_POOL_SIZE", "4"))
DB_MAX_OVERFLOW = int(os.getenv("DB_MAX_OVERFLOW", "2"))
DB_POOL_TIMEOUT = int(os.getenv("DB_POOL_TIMEOUT", "20"))

engine = create_engine(
    DATABASE_URL,
    pool_size=DB_POOL_SIZE,
    max_overflow=DB_MAX_OVERFLOW,
    pool_timeout=DB_POOL_TIMEOUT,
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
