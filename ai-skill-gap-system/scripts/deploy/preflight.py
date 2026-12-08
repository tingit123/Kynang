#!/usr/bin/env python3
"""
Production Deployment Preflight Validator (G18, Section 6.4).
Validates .env.production schema, secret strength & independence, domain syntax,
safe flags, and required files WITHOUT ever printing secret values.

Usage:
    python scripts/deploy/preflight.py --env-file /opt/kynang/.env.production
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path
from typing import Dict, List
from urllib.parse import urlparse

DOMAIN_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$")
WEAK_VALUES = {
    "", "change-me", "change-me-in-env", "changeme", "super-secret-key-halloween-2026",
    "secret", "password", "rootpassword", "skillgap_pass", "admin123", "123456",
}
PLACEHOLDER_RE = re.compile(r"^(replace[_-]?with|your[_-]|change[_-]?me|<)", re.IGNORECASE)


def parse_env_file(path: Path) -> tuple[Dict[str, str], List[str]]:
    env: Dict[str, str] = {}
    errors: List[str] = []
    seen = set()
    for lineno, raw_line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), start=1):
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if "=" not in line:
            errors.append(f"Line {lineno}: invalid KEY=VALUE syntax.")
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        if key in seen:
            errors.append(f"Line {lineno}: duplicate key '{key}'.")
        seen.add(key)
        env[key] = value
    return env, errors


def _is_weak(val: str, min_len: int) -> bool:
    if not val or len(val) < min_len:
        return True
    if val.strip().lower() in WEAK_VALUES:
        return True
    if PLACEHOLDER_RE.match(val.strip()):
        return True
    if len(set(val)) < 8:
        return True
    return False


def validate_env_dict(env: Dict[str, str]) -> List[str]:
    errors: List[str] = []

    if env.get("APP_ENV", "").lower() != "production":
        errors.append("APP_ENV must be 'production'.")
    if env.get("APP_STARTUP_DB_WRITES", "").lower() != "false":
        errors.append("APP_STARTUP_DB_WRITES must be 'false'.")
    if env.get("COOKIE_SECURE", "").lower() != "true":
        errors.append("COOKIE_SECURE must be 'true'.")
    if env.get("DEMO_EMPLOYER_LOGIN", "0").lower() not in ("0", "false", ""):
        errors.append("DEMO_EMPLOYER_LOGIN must be '0' or 'false'.")
    if env.get("NOTIFY_SIMULATE", "0").lower() not in ("0", "false", ""):
        errors.append("NOTIFY_SIMULATE must be '0' or 'false'.")

    api_domain = env.get("API_DOMAIN", "").strip().lower()
    if not api_domain or not DOMAIN_RE.match(api_domain) or api_domain.endswith(".example.com") or api_domain == "example.com":
        errors.append("API_DOMAIN must be a real FQDN (not example.com/placeholder).")

    web_origin = env.get("WEB_ORIGIN", "").strip()
    parsed_web = urlparse(web_origin)
    if parsed_web.scheme != "https" or not parsed_web.netloc or "example.com" in parsed_web.netloc:
        errors.append("WEB_ORIGIN must be a real https:// origin.")

    cors = [o.strip() for o in env.get("CORS_ORIGINS", "").split(",") if o.strip()]
    if not cors:
        errors.append("CORS_ORIGINS must specify at least one exact https:// origin.")
    for o in cors:
        p = urlparse(o)
        if "*" in o or p.scheme != "https" or p.hostname in ("localhost", "127.0.0.1") or "example.com" in (p.hostname or ""):
            errors.append(f"CORS_ORIGINS contains invalid/unsafe origin: {o}")

    if env.get("MYSQL_USER", "").strip().lower() in ("", "root"):
        errors.append("MYSQL_USER must be a non-root application user.")

    secret_rules = [
        ("JWT_SECRET", 32),
        ("MYSQL_ROOT_PASSWORD", 16),
        ("MYSQL_PASSWORD", 16),
        ("CRAWLER_RECRUITMENT_INGEST_TOKEN", 24),
        ("AI_WORKER_API_TOKEN", 24),
    ]
    for key, min_len in secret_rules:
        if _is_weak(env.get(key, ""), min_len):
            errors.append(f"{key} is missing, weak, placeholder, or shorter than {min_len} chars.")

    # Secret independence checks
    independent_keys = ["JWT_SECRET", "CRAWLER_RECRUITMENT_INGEST_TOKEN", "AI_WORKER_API_TOKEN", "MYSQL_ROOT_PASSWORD", "MYSQL_PASSWORD"]
    seen_vals: Dict[str, str] = {}
    for k in independent_keys:
        v = env.get(k, "")
        if not v:
            continue
        if v in seen_vals:
            errors.append(f"{k} must not reuse the same secret value as {seen_vals[v]}.")
        else:
            seen_vals[v] = k

    release_sha = env.get("RELEASE_SHA", "").strip()
    if not release_sha or PLACEHOLDER_RE.match(release_sha):
        errors.append("RELEASE_SHA must be set to a pinned git commit SHA.")

    return errors


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Kynang Production Preflight Validator")
    parser.add_argument("--env-file", required=True, help="Path to .env.production")
    args = parser.parse_args(argv)

    env_path = Path(args.env_file)
    if not env_path.is_file():
        print(f"FAIL: env file not found: {env_path}", file=sys.stderr)
        return 2

    env, parse_errors = parse_env_file(env_path)
    errors = parse_errors + validate_env_dict(env)
    if errors:
        print("PREFLIGHT FAILED (secrets redacted):", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print(f"PREFLIGHT PASSED: {env_path} ({len(env)} keys validated, secrets redacted).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
