"""URL & input validation helpers for the courses module."""
from typing import Optional
from urllib.parse import urlparse
from fastapi import HTTPException, status


def validate_external_url(url: Optional[str], default_url: str = "https://coursera.org") -> str:
    """Validate that an external course URL uses http/https without userinfo or control chars."""
    candidate = (url or "").strip()
    if not candidate:
        return default_url
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in candidate):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="URL khóa học chứa ký tự điều khiển không hợp lệ.",
        )
    if candidate.startswith("//"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="URL khóa học phải khai báo rõ giao thức http/https.",
        )
    parsed = urlparse(candidate)
    if parsed.scheme not in ("http", "https") or not parsed.netloc or parsed.username or parsed.password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="URL khóa học không hợp lệ (chỉ chấp nhận http/https không chứa userinfo).",
        )
    return candidate
