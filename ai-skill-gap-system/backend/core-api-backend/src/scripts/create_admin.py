"""
Explicit one-time Admin Provisioning script (KG-SEC-001).
Idempotent & create-only: NEVER overwrites or resets an existing user's password.

Usage (interactive):
    python src/scripts/create_admin.py

Usage (non-interactive via stdin, never pass password on CLI args):
    printf '%s\n' "$ADMIN_PASS" | python src/scripts/create_admin.py --email admin@example.com --full-name "System Admin" --password-stdin
"""
from __future__ import annotations

import argparse
import getpass
import re
import sys
from typing import Optional

from sqlalchemy.orm import Session

from src.core.security import get_password_hash
from src.database import SessionLocal
from src.models.user import User

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def validate_admin_credentials(email: str, password: str, min_length: int = 12) -> None:
    clean_email = (email or "").strip().lower()
    if not clean_email or not EMAIL_RE.match(clean_email):
        raise ValueError("Email Admin không hợp lệ.")
    if not password or len(password) < min_length:
        raise ValueError(f"Mật khẩu Admin phải có tối thiểu {min_length} ký tự.")
    if len(password.encode("utf-8")) > 72:
        raise ValueError("Mật khẩu Admin không được vượt quá 72 byte.")
    has_upper = any(c.isupper() for c in password)
    has_lower = any(c.islower() for c in password)
    has_digit = any(c.isdigit() for c in password)
    if not (has_upper and has_lower and has_digit):
        raise ValueError("Mật khẩu Admin phải chứa ít nhất chữ hoa, chữ thường và chữ số.")


def provision_admin(
    db: Session,
    email: str,
    password: str,
    full_name: str = "Quản Trị Viên",
    min_password_length: int = 12,
) -> dict:
    """
    Create-only, idempotent admin provisioning.
    Returns {"created": True/False, "email": clean_email}.
    If a user with this email already exists, does NOT modify password or role.
    """
    clean_email = (email or "").strip().lower()
    validate_admin_credentials(clean_email, password, min_length=min_password_length)

    existing = db.query(User).filter(User.email == clean_email).first()
    if existing:
        return {
            "created": False,
            "email": clean_email,
            "role": str(existing.role),
            "message": "Tài khoản đã tồn tại; không ghi đè mật khẩu hay vai trò.",
        }

    new_admin = User(
        email=clean_email,
        password_hash=get_password_hash(password),
        full_name=(full_name or "Quản Trị Viên").strip() or "Quản Trị Viên",
        role="admin",
        is_active=True,
        is_deleted=False,
    )
    db.add(new_admin)
    db.commit()
    return {
        "created": True,
        "email": clean_email,
        "role": "admin",
        "message": "Đã tạo tài khoản Admin mới thành công.",
    }


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Create-only idempotent Admin provisioning")
    parser.add_argument("--email", help="Admin email address")
    parser.add_argument("--full-name", default="Quản Trị Viên", help="Display name")
    parser.add_argument(
        "--password-stdin",
        action="store_true",
        help="Read password from stdin (first line) instead of interactive prompt",
    )
    args = parser.parse_args(argv)

    try:
        email = (args.email or input("Nhập email Admin: ")).strip()
        if args.password_stdin:
            password = sys.stdin.readline().rstrip("\r\n")
        else:
            password = getpass.getpass("Nhập mật khẩu Admin (tối thiểu 12 ký tự, gồm hoa/thường/số): ")
            confirm = getpass.getpass("Nhập lại mật khẩu Admin: ")
            if password != confirm:
                print("❌ Mật khẩu xác nhận không khớp!", file=sys.stderr)
                return 1

        full_name = args.full_name
        if not args.email:
            entered_name = input("Nhập tên hiển thị (mặc định 'Quản Trị Viên'): ").strip()
            if entered_name:
                full_name = entered_name

        db = SessionLocal()
        try:
            result = provision_admin(db, email=email, password=password, full_name=full_name)
        finally:
            db.close()

        prefix = "✅" if result["created"] else "ℹ️"
        print(f"{prefix} {result['message']} ({result['email']})")
        return 0
    except ValueError as exc:
        print(f"❌ {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nĐã hủy tác vụ.", file=sys.stderr)
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
