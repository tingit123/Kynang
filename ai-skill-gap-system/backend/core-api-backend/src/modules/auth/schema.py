"""
Pydantic Schemas cho Xác thực & Phân quyền (Authentication & RBAC)
"""
import re
from typing import Optional
from pydantic import BaseModel, EmailStr, Field, field_validator

VN_PHONE_RE = re.compile(r"^(?:0|\+84)[235789]\d{8,9}$")


def validate_vn_phone(value: Optional[str], required: bool = False) -> Optional[str]:
    if value is None:
        if required:
            raise ValueError("Vui lòng nhập số điện thoại liên hệ hợp lệ.")
        return None
    cleaned = re.sub(r"[\s.\-()]+", "", value.strip())
    if not cleaned:
        if required:
            raise ValueError("Vui lòng nhập số điện thoại liên hệ hợp lệ.")
        return None
    if not VN_PHONE_RE.match(cleaned):
        raise ValueError("Số điện thoại không hợp lệ (cần đúng định dạng số Việt Nam 10–11 chữ số, ví dụ 0901234567).")
    return cleaned


class RegisterRequest(BaseModel):
    role: str = Field(..., description="Chức vụ: worker, employer, course_provider")
    email: EmailStr = Field(..., description="Email đăng nhập")
    password: str = Field(..., min_length=8, description="Mật khẩu tối thiểu 8 ký tự")
    
    # Dành cho Worker (Người lao động)
    full_name: Optional[str] = None
    
    # Dành cho Employer (Nhà tuyển dụng)
    company_name: Optional[str] = None
    contact_name: Optional[str] = None
    phone: Optional[str] = None
    
    # Dành cho Course Provider (Đơn vị đào tạo)
    provider_name: Optional[str] = None
    website: Optional[str] = None
    description: Optional[str] = None

    @field_validator("phone")
    @classmethod
    def _validate_phone(cls, v: Optional[str]) -> Optional[str]:
        return validate_vn_phone(v, required=False)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, description="Mật khẩu hiện tại")
    new_password: str = Field(..., min_length=8, max_length=128, description="Mật khẩu mới tối thiểu 8 ký tự")


class LoginRequest(BaseModel):
    email: str = Field(..., description="Email hoặc tên đăng nhập")
    password: str = Field(..., description="Mật khẩu")


class AuthResponse(BaseModel):
    role: str
    display_name: str
    is_verified: bool = True
    access_token: Optional[str] = None
    user_id: Optional[int] = None
    email: Optional[str] = None
    user: Optional[dict] = None


class UserMeResponse(BaseModel):
    user_id: int
    email: str
    role: str
    display_name: str
    is_verified: bool = True
    company_name: Optional[str] = None
    company_logo_url: Optional[str] = None
    company_description: Optional[str] = None
    company_phone: Optional[str] = None
