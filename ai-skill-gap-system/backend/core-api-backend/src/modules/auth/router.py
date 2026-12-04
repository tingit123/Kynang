"""
Router: Xác Thực Người Dùng & Phân Quyền (Authentication & RBAC)
Bao gồm: Đăng ký (3 vai trò), Đăng nhập (Set Cookie HttpOnly), Đăng xuất, Lấy thông tin /me.
"""
import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status, Request, Response
from sqlalchemy.orm import Session

from src.database import get_db
from src.models.user import User, Employer, Worker
from src.core.security import get_current_user, require_role
from src.schemas.auth import RegisterRequest, LoginRequest, AuthResponse, UserMeResponse
from src.controllers.auth_controller import AuthController
from pydantic import BaseModel, Field

logger = logging.getLogger("auth_router")
router = APIRouter()


@router.post("/demo/employer", response_model=AuthResponse)
def demo_employer_login(request: Request, response: Response, db: Session = Depends(get_db)):
    """Explicitly enabled local demo entry; never chooses an arbitrary user or admin."""
    import os
    from datetime import datetime
    from src.core.security import create_access_token, COOKIE_SECURE
    if os.getenv("DEMO_EMPLOYER_LOGIN", "0") != "1":
        raise HTTPException(404, "Đăng nhập employer demo chưa được bật")
    origin = request.headers.get("origin")
    allowed_origins = {"http://localhost:8080", "http://127.0.0.1:8080", "http://localhost:8081", "http://127.0.0.1:8081"}
    if origin and origin not in allowed_origins:
        raise HTTPException(403, "Đăng nhập demo chỉ dành cho giao diện localhost")
    user = db.query(User).filter_by(email="evidence.employer@demo.local").first()
    if not user or user.role != "employer" or user.is_deleted or not user.is_active:
        raise HTTPException(409, "Tài khoản employer demo chưa sẵn sàng; hãy chạy seed demo")
    employer = db.query(Employer).filter_by(user_id=user.id).first()
    if not employer or not employer.is_verified:
        raise HTTPException(403, "Tài khoản employer demo chưa được duyệt")
    profile = AuthController.get_me(user, db)
    if not profile.is_verified:
        raise HTTPException(403, "Tài khoản employer demo chưa được duyệt")
    user.last_login_at = datetime.utcnow()
    token = create_access_token({"sub": str(user.id), "role": "employer", "name": profile.display_name})
    db.commit()
    response.set_cookie("access_token", token, max_age=28800, expires=28800, path="/", httponly=True, samesite="lax", secure=COOKIE_SECURE)
    return AuthResponse(role="employer", display_name=profile.display_name, is_verified=True, access_token=token,
                        user_id=user.id, email=user.email,
                        company_name=user.company_name,
                        company_logo_url=user.company_logo_url,
                        company_description=user.company_description,
                        user={"id": user.id, "user_id": user.id, "email": user.email, "role": "employer",
                              "full_name": user.full_name, "company_name": user.company_name,
                              "company_logo_url": user.company_logo_url,
                              "company_description": user.company_description, "company_phone": employer.phone, "is_verified": True})


class ProfileUpdate(BaseModel):
    full_name: str = Field(min_length=1, max_length=150)
    company_name: Optional[str] = Field(default=None, max_length=200)
    company_logo_url: Optional[str] = Field(default=None, max_length=500)
    company_description: Optional[str] = Field(default=None, max_length=10000)


class EmployerProfileUpdate(ProfileUpdate):
    company_name: str = Field(min_length=1, max_length=200)
    company_phone: Optional[str] = Field(default=None, max_length=50)


@router.put("/employer/profile")
def update_employer_profile(
    payload: EmployerProfileUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_role("employer")),
):
    if not payload.full_name.strip() or not payload.company_name.strip():
        raise HTTPException(422, "Vui lòng nhập họ tên và tên doanh nghiệp")
    employer = db.query(Employer).filter_by(user_id=user.id).first()
    if employer is None:
        raise HTTPException(409, "Tài khoản chưa có hồ sơ nhà tuyển dụng")
    fields = payload.model_dump(exclude={"company_phone"}, exclude_unset=True)
    for field, value in fields.items():
        setattr(user, field, value.strip() if value is not None else None)
    employer.contact_name = user.full_name
    if "company_phone" in payload.model_fields_set:
        employer.phone = (payload.company_phone or "").strip() or None
    db.commit()
    return {**{field: getattr(user, field) for field in (
        "full_name", "company_name", "company_logo_url", "company_description"
    )}, "company_phone": employer.phone}


@router.put("/profile")
def update_profile(payload: ProfileUpdate, db: Session = Depends(get_db),
                   user: User = Depends(get_current_user)):
    if not payload.full_name.strip():
        raise HTTPException(422, "Vui lòng nhập họ tên")
    fields = payload.model_dump(exclude_unset=True)
    if user.role != "employer" and fields.keys() - {"full_name"}:
        raise HTTPException(403, "Chỉ nhà tuyển dụng được cập nhật hồ sơ công ty")
    for key, value in fields.items():
        setattr(user, key, value)
    if user.role == "employer":
        employer = db.query(Employer).filter_by(user_id=user.id).first()
        if employer:
            employer.contact_name = payload.full_name
    elif user.role in ("worker", "candidate"):
        worker = db.query(Worker).filter_by(user_id=user.id).first()
        if worker:
            worker.full_name = payload.full_name
    db.commit()
    return {"full_name": user.full_name, "company_name": user.company_name,
            "company_logo_url": user.company_logo_url,
            "company_description": user.company_description}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    """
    Đăng ký tài khoản mới:
    - worker: Người lao động
    - employer: Nhà tuyển dụng
    - course_provider: Đơn vị đào tạo
    (Tuyệt đối không cho phép đăng ký admin qua API)
    """
    return AuthController.register(payload, db)


@router.post("/login", response_model=AuthResponse)
async def login(
    request: Request,
    response: Response,
    payload: Optional[LoginRequest] = None,
    db: Session = Depends(get_db),
):
    """
    Đăng nhập hệ thống:
    - Nhận email + password (hỗ trợ cả JSON body lẫn form data của Swagger)
    - Kiểm tra rate limit (5 lần sai trong 15 phút)
    - Gắn Cookie HttpOnly access_token (hết hạn 8 giờ)
    - Trả về { role, display_name, is_verified, access_token }
    """
    # Nếu client gửi JSON body
    if payload and payload.email and payload.password:
        return AuthController.login(payload, request, response, db)

    # Nếu gửi qua form data hoặc JSON raw
    email = None
    password = None
    content_type = request.headers.get("content-type", "")

    if "application/json" in content_type:
        try:
            body = await request.json()
            email = body.get("email") or body.get("username")
            password = body.get("password")
        except Exception:
            pass
    else:
        try:
            form = await request.form()
            email = form.get("username") or form.get("email")
            password = form.get("password")
        except Exception:
            pass

    if not email or not password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng cung cấp email và mật khẩu",
        )

    req = LoginRequest(email=email, password=password)
    return AuthController.login(req, request, response, db)


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """
    Đăng xuất: Xóa cookie HttpOnly và đưa token vào blacklist.
    """
    return AuthController.logout(request, response, db)


@router.get("/me", response_model=UserMeResponse)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Lấy thông tin người dùng đang đăng nhập:
    Trả về { user_id, email, role, display_name, is_verified }
    """
    return AuthController.get_me(current_user, db)
