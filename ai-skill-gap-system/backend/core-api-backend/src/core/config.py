"""
Centralized Runtime Configuration & Production Fail-Fast Validator.

Rules:
- In APP_ENV=production, missing/empty/weak/default secrets or unsafe flags
  raise RuntimeError on startup without ever printing secret values.
- In development/test, safe local defaults are preserved so existing local
  workflows and offline unit tests continue to work smoothly.
"""
from __future__ import annotations

import os
from typing import List, Set
from urllib.parse import urlparse


WEAK_SECRET_VALUES: Set[str] = {
    "",
    "change-me",
    "change-me-in-env",
    "changeme",
    "super-secret-key-halloween-2026",
    "secret",
    "password",
    "rootpassword",
    "skillgap_pass",
    "admin123",
    "123456",
    "12345678",
    "dev-secret",
    "test-secret",
}

PLACEHOLDER_PREFIXES = (
    "replace_with_",
    "replace-with-",
    "your_",
    "your-",
    "<",
    "change_me",
    "change-me",
)

DEFAULT_DEV_ORIGINS = (
    "http://localhost:8080,http://127.0.0.1:8080,"
    "http://localhost:8081,http://127.0.0.1:8081,"
    "http://localhost:8000,http://127.0.0.1:8000,"
    "http://localhost:3000,http://127.0.0.1:3000,"
    "http://localhost:5173,http://127.0.0.1:5173"
)


def get_app_env() -> str:
    return os.getenv("APP_ENV", "development").strip().lower() or "development"


def is_production() -> bool:
    return get_app_env() == "production"


def parse_bool_env(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in ("1", "true", "yes", "on")


def get_allowed_origins() -> List[str]:
    raw = os.getenv("CORS_ORIGINS")
    if raw is None or not raw.strip():
        raw = "" if is_production() else DEFAULT_DEV_ORIGINS
    origins: List[str] = []
    for item in raw.split(","):
        cleaned = item.strip().rstrip("/")
        if cleaned:
            origins.append(cleaned)
    return origins


def get_trusted_proxies() -> Set[str]:
    raw = os.getenv("TRUSTED_PROXIES", "127.0.0.1,::1")
    return {item.strip() for item in raw.split(",") if item.strip()}


def get_cookie_samesite() -> str:
    val = os.getenv("COOKIE_SAMESITE", "lax").strip().lower()
    return val if val in ("lax", "strict", "none") else "lax"


def get_cookie_domain() -> str | None:
    val = os.getenv("COOKIE_DOMAIN", "").strip()
    return val or None


def _is_weak_secret(value: str, min_length: int = 32, min_unique_chars: int = 8) -> bool:
    if not value:
        return True
    lowered = value.strip().lower()
    if lowered in WEAK_SECRET_VALUES:
        return True
    if any(lowered.startswith(prefix) for prefix in PLACEHOLDER_PREFIXES):
        return True
    if len(value) < min_length:
        return True
    if len(set(value)) < min_unique_chars:
        return True
    return False


def validate_production_settings() -> None:
    """
    Fail-fast validation for APP_ENV=production.
    Never includes secret values in exception messages.
    """
    if not is_production():
        return

    errors: List[str] = []

    jwt_secret = os.getenv("JWT_SECRET", "")
    if _is_weak_secret(jwt_secret, min_length=32, min_unique_chars=10):
        errors.append(
            "JWT_SECRET must be set to a strong non-default secret (>=32 chars, >=10 unique chars) in production."
        )

    db_host = os.getenv("DB_HOST", "").strip()
    db_name = os.getenv("DB_NAME", "").strip()
    db_user = os.getenv("DB_USER", "").strip()
    db_pass = os.getenv("DB_PASS", "")
    if not db_host or not db_name or not db_user:
        errors.append("DB_HOST, DB_NAME, and DB_USER must be explicitly configured in production.")
    if db_user.lower() == "root":
        errors.append("DB_USER must not be 'root' for application runtime in production.")
    if _is_weak_secret(db_pass, min_length=12, min_unique_chars=6):
        errors.append(
            "DB_PASS must be set to a strong non-default password (>=12 chars) in production."
        )

    if not parse_bool_env("COOKIE_SECURE", default=False):
        errors.append("COOKIE_SECURE must be true in production.")

    if get_cookie_samesite() == "none" and not parse_bool_env("COOKIE_SECURE", default=False):
        errors.append("COOKIE_SAMESITE=none requires COOKIE_SECURE=true.")

    origins = get_allowed_origins()
    if not origins:
        errors.append("CORS_ORIGINS must define at least one explicit HTTPS origin in production.")
    else:
        for origin in origins:
            if origin == "*" or "*" in origin:
                errors.append("CORS_ORIGINS must not contain wildcards in production.")
                break
            parsed = urlparse(origin)
            if parsed.scheme != "https" or not parsed.netloc:
                errors.append(f"CORS_ORIGINS entry '{origin}' must be an exact https:// origin in production.")
                break
            if parsed.hostname in ("localhost", "127.0.0.1", "0.0.0.0"):
                errors.append("CORS_ORIGINS must not include localhost/loopback in production.")
                break

    if parse_bool_env("APP_STARTUP_DB_WRITES", default=False):
        errors.append("APP_STARTUP_DB_WRITES must be false for web runtime in production (run migrations separately).")

    if parse_bool_env("DEMO_EMPLOYER_LOGIN", default=False):
        errors.append("DEMO_EMPLOYER_LOGIN must be 0/false in production.")

    if parse_bool_env("NOTIFY_SIMULATE", default=False):
        errors.append("NOTIFY_SIMULATE must be 0/false in production.")

    ingest_token = os.getenv("CRAWLER_RECRUITMENT_INGEST_TOKEN", "").strip()
    worker_token = os.getenv("AI_WORKER_API_TOKEN", "").strip()
    if ingest_token:
        if _is_weak_secret(ingest_token, min_length=24, min_unique_chars=8):
            errors.append("CRAWLER_RECRUITMENT_INGEST_TOKEN is too weak (<24 chars or default).")
        if ingest_token == jwt_secret:
            errors.append("CRAWLER_RECRUITMENT_INGEST_TOKEN must be independent from JWT_SECRET.")

    if worker_token:
        if _is_weak_secret(worker_token, min_length=24, min_unique_chars=8):
            errors.append("AI_WORKER_API_TOKEN is too weak (<24 chars or default).")
        if worker_token == jwt_secret or (ingest_token and worker_token == ingest_token):
            errors.append("AI_WORKER_API_TOKEN must be independent from JWT_SECRET and CRAWLER_RECRUITMENT_INGEST_TOKEN.")

    if errors:
        raise RuntimeError(
            "Production configuration validation failed:\n- " + "\n- ".join(errors)
        )
