"""
Auth Controller: Xử lý nghiệp vụ Đăng ký, Đăng nhập, Đăng xuất, Thông tin tài khoản
"""
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional

from fastapi import HTTPException, status, Response, Request
from sqlalchemy import func
from sqlalchemy.orm import Session

from src.models.user import User, Worker, Company, Employer, CourseProvider, TokenBlacklist
from src.schemas.auth import RegisterRequest, LoginRequest, AuthResponse, UserMeResponse
from src.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    check_login_rate_limit,
    record_failed_attempt,
    reset_failed_attempts,
    get_client_ip,
    extract_auth_token,
    COOKIE_SECURE,
    COOKIE_SAMESITE,
    COOKIE_DOMAIN,
)

logger = logging.getLogger("auth_controller")


class AuthController:
    @staticmethod
    def register(req: RegisterRequest, db: Session) -> dict:
        """Đăng ký tài khoản mới trong 1 transaction an toàn (rollback khi lỗi)."""
        role = req.role.strip().lower()
        if role == "candidate":
            role = "worker"
        elif role == "provider":
            role = "course_provider"

        # 1. Chặn đăng ký role admin
        if role == "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Không được phép đăng ký tài khoản Quản trị viên (Admin).",
            )

        if role not in ("worker", "employer", "course_provider"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Chức vụ '{role}' không hợp lệ. Chọn worker, employer hoặc course_provider.",
            )

        # 1b. Chống BCrypt 72-byte truncation collision và kiểm tra tối thiểu chữ + số
        if len(req.password.encode("utf-8")) > 72:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Mật khẩu không được vượt quá 72 byte.",
            )

        # 2. Kiểm tra email trùng
        clean_email = req.email.strip().lower()
        existing = db.query(User).filter(func.lower(User.email) == clean_email).first()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Email này đã được đăng ký",
            )

        # 3. Tạo User và thông tin chức vụ trong một transaction
        try:
            hashed_pwd = get_password_hash(req.password)
            display_name = req.full_name or req.contact_name or req.provider_name or clean_email.split("@")[0]

            new_user = User(
                email=clean_email,
                password_hash=hashed_pwd,
                full_name=display_name,
                role=role,
                is_active=True,
                is_deleted=False,
            )
            db.add(new_user)
            db.flush()  # Sinh new_user.id

            is_verified = True

            if role == "worker":
                worker = Worker(
                    user_id=new_user.id,
                    full_name=req.full_name or display_name,
                )
                db.add(worker)
                is_verified = True

            elif role == "employer":
                # Tìm công ty trong companies (TRIM, không phân biệt hoa thường), chưa có thì tạo
                comp_name = (req.company_name or "").strip()
                if not comp_name:
                    raise HTTPException(status_code=400, detail="Vui lòng cung cấp tên công ty.")

                company = db.query(Company).filter(func.lower(func.trim(Company.name)) == comp_name.lower()).first()
                if not company:
                    company = Company(
                        employer_id=new_user.id,
                        name=comp_name,
                    )
                    db.add(company)
                    db.flush()

                employer = Employer(
                    user_id=new_user.id,
                    company_id=company.id,
                    contact_name=(req.contact_name or "").strip(),
                    phone=(req.phone or "").strip(),
                    is_verified=False,
                )
                db.add(employer)
                new_user.company_name = comp_name
                is_verified = False

            elif role == "course_provider":
                prov_name = (req.provider_name or req.company_name or req.full_name or "").strip()
                if not prov_name:
                    raise HTTPException(status_code=400, detail="Vui lòng cung cấp tên đơn vị đào tạo.")

                # Kiểm tra provider_name trùng
                existing_prov = db.query(CourseProvider).filter(func.lower(CourseProvider.provider_name) == prov_name.lower()).first()
                if existing_prov:
                    raise HTTPException(status_code=409, detail=f"Tên đơn vị đào tạo '{prov_name}' đã tồn tại.")

                provider = CourseProvider(
                    user_id=new_user.id,
                    provider_name=prov_name,
                    website=(req.website or "").strip() or None,
                    description=(req.description or "").strip() or None,
                    is_verified=False,
                )
                db.add(provider)
                is_verified = False

            db.commit()
            db.refresh(new_user)

            return {
                "message": "Đăng ký thành công",
                "user_id": new_user.id,
                "role": role,
                "display_name": display_name,
                "is_verified": is_verified,
            }

        except HTTPException:
            db.rollback()
            raise
        except Exception as e:
            db.rollback()
            logger.error(f"Lỗi khi đăng ký user: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Đã xảy ra lỗi hệ thống khi tạo tài khoản. Vui lòng thử lại.",
            )

    @staticmethod
    def login(req: LoginRequest, request: Request, response: Response, db: Session) -> AuthResponse:
        """Đăng nhập hệ thống: kiểm tra rate limit, xác thực mật khẩu bcrypt, ghi last_login, gắn cookie HttpOnly."""
        client_ip = get_client_ip(request)
        email_clean = req.email.strip().lower()

        # 1. Kiểm tra giới hạn 5 lần sai trong 15 phút
        check_login_rate_limit(email_clean, client_ip)

        # 2. Truy vấn user theo email chính xác (không fuzzy prefix match)
        user = db.query(User).filter(func.lower(User.email) == email_clean).first()

        if not user or getattr(user, "is_deleted", False):
            record_failed_attempt(email_clean, client_ip)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Email hoặc mật khẩu không đúng",
            )

        # 3. Kiểm tra mật khẩu bcrypt thật (tuyệt đối không có demo password bypass)
        valid_pwd = verify_password(req.password, user.password_hash)

        if not valid_pwd:
            record_failed_attempt(email_clean, client_ip)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Email hoặc mật khẩu không đúng",
            )

        # 4. Kiểm tra tài khoản có bị khóa không
        if not getattr(user, "is_active", True):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Tài khoản đã bị khoá",
            )

        # Xóa số lần sai khi đăng nhập đúng
        reset_failed_attempts(email_clean, client_ip)

        # 5. Cập nhật thời gian đăng nhập
        user.last_login_at = datetime.now(timezone.utc)
        db.commit()

        # 6. Xác định is_verified và display_name
        is_verified = True
        display_name = user.full_name or email_clean.split("@")[0]
        actual_role = str(user.role)
        company_phone = None

        if actual_role == "employer":
            emp = db.query(Employer).filter(Employer.user_id == user.id).first()
            if emp:
                company_phone = emp.phone
                is_verified = bool(emp.is_verified)
                if emp.contact_name:
                    display_name = emp.contact_name
        elif actual_role in ("course_provider", "provider"):
            prov = db.query(CourseProvider).filter(CourseProvider.user_id == user.id).first()
            if prov:
                is_verified = bool(prov.is_verified)
                if prov.provider_name:
                    display_name = prov.provider_name
        elif actual_role in ("worker", "candidate"):
            w = db.query(Worker).filter(Worker.user_id == user.id).first()
            if w and w.full_name:
                display_name = w.full_name

        # 7. Tạo JWT Access Token (8 giờ)
        token_payload = {
            "sub": str(user.id),
            "email": user.email,
            "role": actual_role,
            "name": display_name,
        }
        access_token = create_access_token(token_payload)

        # 8. Gắn Cookie HttpOnly, SameSite theo cấu hình (mặc định Lax), 8 giờ (28800s)
        cookie_kwargs = {
            "key": "access_token",
            "value": access_token,
            "max_age": 28800,
            "expires": 28800,
            "path": "/",
            "httponly": True,
            "samesite": COOKIE_SAMESITE,
            "secure": COOKIE_SECURE,
        }
        if COOKIE_DOMAIN:
            cookie_kwargs["domain"] = COOKIE_DOMAIN
        response.set_cookie(**cookie_kwargs)

        user_dict = {
            "id": user.id,
            "user_id": user.id,
            "email": user.email,
            "role": actual_role,
            "full_name": display_name,
            "display_name": display_name,
            "is_verified": is_verified,
            "company_name": user.company_name,
            "company_logo_url": user.company_logo_url,
            "company_description": user.company_description,
            "company_phone": company_phone,
        }

        return AuthResponse(
            role=actual_role,
            display_name=display_name,
            is_verified=is_verified,
            access_token=access_token,
            user_id=user.id,
            email=user.email,
            user=user_dict,
        )

    @staticmethod
    def logout(request: Request, response: Response, db: Session) -> dict:
        """Đăng xuất: đưa cả cookie token và Bearer token (nếu có) vào blacklist và xóa cookie."""
        tokens_to_revoke = set()
        cookie_tok = request.cookies.get("access_token")
        if cookie_tok:
            tokens_to_revoke.add(cookie_tok)
        header_tok = extract_auth_token(request)
        if header_tok:
            tokens_to_revoke.add(header_tok)

        for tok in tokens_to_revoke:
            try:
                exists = db.query(TokenBlacklist).filter(TokenBlacklist.token == tok).first()
                if not exists:
                    db.add(TokenBlacklist(token=tok))
                    db.commit()
            except Exception:
                db.rollback()

        # Xóa cookie
        delete_kwargs = {
            "key": "access_token",
            "path": "/",
            "httponly": True,
            "samesite": COOKIE_SAMESITE,
            "secure": COOKIE_SECURE,
        }
        if COOKIE_DOMAIN:
            delete_kwargs["domain"] = COOKIE_DOMAIN
        response.delete_cookie(**delete_kwargs)
        return {"message": "Đăng xuất thành công"}

    @staticmethod
    def get_me(current_user: User, db: Session) -> UserMeResponse:
        """Lấy thông tin người dùng hiện tại."""
        is_verified = True
        display_name = current_user.full_name or current_user.email.split("@")[0]
        actual_role = str(current_user.role)
        company_phone = None

        if actual_role == "employer":
            emp = db.query(Employer).filter(Employer.user_id == current_user.id).first()
            if emp:
                company_phone = emp.phone
                is_verified = bool(emp.is_verified)
                if emp.contact_name:
                    display_name = emp.contact_name
        elif actual_role in ("course_provider", "provider"):
            prov = db.query(CourseProvider).filter(CourseProvider.user_id == current_user.id).first()
            if prov:
                is_verified = bool(prov.is_verified)
                if prov.provider_name:
                    display_name = prov.provider_name
        elif actual_role in ("worker", "candidate"):
            w = db.query(Worker).filter(Worker.user_id == current_user.id).first()
            if w and w.full_name:
                display_name = w.full_name

        return UserMeResponse(
            user_id=current_user.id,
            email=current_user.email,
            role=actual_role,
            display_name=display_name,
            is_verified=is_verified,
            company_name=current_user.company_name,
            company_logo_url=current_user.company_logo_url,
            company_description=current_user.company_description,
            company_phone=company_phone,
        )
