"""Persisted in-app delivery and multi-employer transactional email (SMTP / Resend / SendGrid).

Never retries uncertainty automatically.
"""
import base64
import os
import re
import socket
import smtplib
import ssl
from datetime import datetime, timedelta
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid
from html import escape as html_escape

import httpx
from sqlalchemy import update
from src.database import SessionLocal
from src.models.job import JobApplication
from src.models.user import User
from src.models.quick_hire import ApplicationStatusEvent
from src.models.notification import NotificationBatch, NotificationRecipient, UserNotification, NotificationAttachment
from src.services import template_converter as tpl_conv

SUCCESS = {"sent", "read"}
TERMINAL = SUCCESS | {"failed", "unknown", "missing_contact"}
QUOTA_COUNTED_STATUSES = ("queued", "sending", "sent", "read", "unknown")
EMAIL_EXTRACT_RE = re.compile(r"[A-Za-z0-9._+\-]+@(?:[A-Za-z0-9\-]+\.)+[A-Za-z]{2,}")


def simulated():
    return os.getenv("NOTIFY_SIMULATE", "0") == "1"


def platform_brand_name() -> str:
    return (os.getenv("EMAIL_BRAND_NAME", "Skill Lens Lab") or "Skill Lens Lab").strip()


def platform_from_email() -> str:
    return (os.getenv("EMAIL_FROM", "").strip() or os.getenv("SMTP_FROM", "").strip())


def email_provider() -> str:
    explicit = os.getenv("EMAIL_PROVIDER", "auto").strip().lower()
    if explicit in {"smtp", "resend", "sendgrid"}:
        return explicit
    if os.getenv("RESEND_API_KEY", "").strip():
        return "resend"
    if os.getenv("SENDGRID_API_KEY", "").strip():
        return "sendgrid"
    return "smtp"


def smtp_enabled():
    return not smtp_configuration_error()


def email_enabled():
    return not email_configuration_error()


def smtp_configuration_error():
    required = ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM")
    missing = [key for key in required if not os.getenv(key, "").strip()]
    if missing:
        return "Thiếu cấu hình: " + ", ".join(missing)
    try:
        port = int(os.environ["SMTP_PORT"])
    except ValueError:
        return "SMTP_PORT phải là số"
    if not 0 < port < 65536:
        return "SMTP_PORT không hợp lệ"
    mode = os.getenv("SMTP_SECURITY", "starttls")
    if mode not in {"starttls", "ssl", "none"}:
        return "SMTP_SECURITY không hợp lệ"
    if not valid_email(os.environ["SMTP_FROM"]):
        return "SMTP_FROM phải là địa chỉ email hợp lệ"
    if os.environ["SMTP_HOST"].strip().lower() == "smtp.gmail.com":
        if (port, mode) not in {(587, "starttls"), (465, "ssl")}:
            return "Gmail cần cổng 587/STARTTLS hoặc 465/SSL"
    return None


def email_configuration_error():
    provider = email_provider()
    if provider == "smtp":
        return smtp_configuration_error()
    from_addr = platform_from_email()
    if provider == "resend":
        if not os.getenv("RESEND_API_KEY", "").strip():
            return "Thiếu cấu hình: RESEND_API_KEY"
        if not valid_email(from_addr):
            return "EMAIL_FROM hoặc SMTP_FROM phải là địa chỉ email hợp lệ cho Resend"
        return None
    if provider == "sendgrid":
        if not os.getenv("SENDGRID_API_KEY", "").strip():
            return "Thiếu cấu hình: SENDGRID_API_KEY"
        if not valid_email(from_addr):
            return "EMAIL_FROM hoặc SMTP_FROM phải là địa chỉ email hợp lệ cho SendGrid"
        return None
    return f"EMAIL_PROVIDER không hợp lệ: {provider}"


def valid_email(value):
    return bool(value and re.fullmatch(r"[A-Za-z0-9._+\-]+@(?:[A-Za-z0-9\-]+\.)+[A-Za-z]{2,}", value))


def sanitize_header_text(value: str, max_len: int = 120) -> str:
    cleaned = re.sub(r"[\r\n\t]+", " ", str(value or "")).strip()
    cleaned = re.sub(r"\s{2,}", " ", cleaned)
    return cleaned[:max_len].strip()


def extract_valid_email(value: str | None) -> str | None:
    if not value:
        return None
    raw = str(value).strip()
    if "\r" in raw or "\n" in raw:
        return None
    if valid_email(raw):
        return raw
    match = EMAIL_EXTRACT_RE.search(raw)
    if match and valid_email(match.group(0)):
        return match.group(0)
    return None


def format_from_display(sender_name: str) -> str:
    clean_name = sanitize_header_text(sender_name, max_len=90)
    if not clean_name:
        return ""
    brand = sanitize_header_text(platform_brand_name(), max_len=40)
    return clean_name if (not brand or brand.casefold() in clean_name.casefold()) else f"{clean_name} qua {brand}"


def format_from_header(sender_name: str, from_email: str) -> str:
    display = format_from_display(sender_name)
    if not display:
        return from_email
    return formataddr((display, from_email))


def format_from_utf8(sender_name: str, from_email: str) -> str:
    """Clean UTF-8 'Display <email>' for HTTP transactional APIs (Resend)."""
    display = format_from_display(sender_name).replace('"', "").replace("<", "").replace(">", "").strip()
    return f"{display} <{from_email}>" if display else from_email


def format_reply_to_header(reply_to: str | None, sender_name: str = "") -> str | None:
    if not reply_to or "\r" in str(reply_to) or "\n" in str(reply_to):
        return None
    addr = str(reply_to).strip()
    if not valid_email(addr):
        return None
    clean_name = sanitize_header_text(sender_name, max_len=90)
    return formataddr((clean_name, addr)) if clean_name else addr


def resolve_employer_sender(db, actor, job=None, reply_contact_field: str = "") -> dict:
    """Resolve per-employer From display name and Reply-To email without spoofing platform From domain."""
    sender_name = sanitize_header_text(
        (getattr(actor, "company_name", None) if actor else None)
        or (getattr(job, "company", None) if job else None)
        or (getattr(actor, "full_name", None) if actor else None)
        or "",
        max_len=90,
    )
    reply_to = extract_valid_email(reply_contact_field)
    if not reply_to and job is not None and db is not None:
        try:
            from src.models.recruitment_process import RecruiterContact
            contact = db.query(RecruiterContact).filter_by(job_id=job.id).first()
            if contact:
                reply_to = extract_valid_email(getattr(contact, "email", None))
        except Exception:
            pass
    if not reply_to and actor is not None:
        reply_to = extract_valid_email(getattr(actor, "email", None))
    from_addr = platform_from_email()
    brand = platform_brand_name()
    from_display = (
        (sender_name if (not brand or brand.casefold() in sender_name.casefold()) else f"{sender_name} qua {brand}")
        if sender_name else brand
    )
    return {
        "sender_name": sender_name or brand,
        "from_display": from_display,
        "from_email": from_addr or None,
        "reply_to": reply_to,
        "provider": email_provider(),
    }


def daily_email_quota_limit() -> int:
    raw = os.getenv("EMAIL_DAILY_QUOTA_PER_EMPLOYER", "100").strip()
    try:
        val = int(raw)
        return max(0, val)
    except ValueError:
        return 100


def get_employer_email_quota(db, actor_id: int | None) -> dict:
    limit = daily_email_quota_limit()
    if not actor_id or db is None:
        return {"limit": limit, "used": 0, "remaining": limit if limit > 0 else None, "window_hours": 24}
    cutoff = datetime.utcnow() - timedelta(hours=24)
    used = (
        db.query(NotificationRecipient)
        .join(NotificationBatch, NotificationBatch.id == NotificationRecipient.batch_id)
        .filter(
            NotificationBatch.actor_id == actor_id,
            NotificationRecipient.channel == "email",
            NotificationRecipient.status.in_(QUOTA_COUNTED_STATUSES),
            NotificationBatch.created_at >= cutoff,
        )
        .count()
    )
    remaining = max(0, limit - used) if limit > 0 else None
    return {"limit": limit, "used": int(used), "remaining": remaining, "window_hours": 24}


class DeliveryError(Exception):
    def __init__(self, message, status="failed", kind="temporary", retryable=True):
        super().__init__(message)
        self.status, self.kind, self.retryable = status, kind, retryable


def _split_body_and_signature(body: str):
    lines = (body or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    closing_re = re.compile(r"^(?:\*\*)?(trân trọng|thân mến|kính thư|best regards|regards|sincerely|kind regards|--)\b", re.IGNORECASE)
    split_idx = -1
    for i in range(max(0, len(lines) - 10), len(lines)):
        if closing_re.match(lines[i].strip()):
            split_idx = i
            break
    if split_idx < 0:
        return "\n".join(lines), []
    main = "\n".join(lines[:split_idx]).rstrip("\n")
    sig = []
    for ln in (l.strip() for l in lines[split_idx:] if l.strip()):
        plain_ln = tpl_conv.render_body_plain(ln)
        if sig and tpl_conv.render_body_plain(sig[-1]).casefold() == plain_ln.casefold():
            continue
        if sig and closing_re.match(sig[0]) and plain_ln.casefold() in tpl_conv.render_body_plain(sig[0]).casefold() and len(plain_ln) > 2:
            continue
        sig.append(ln)
    return main, sig


def render_preview_body_html(body: str) -> str:
    """Shared HTML body (main + separated signature) rendered from single-source body_template."""
    main_text, sig_lines = _split_body_and_signature(body)
    body_html = tpl_conv.render_body_html(main_text if main_text.strip() else body)
    if not sig_lines:
        return body_html
    sig_html = tpl_conv.render_body_html("\n".join(sig_lines))
    return f"{body_html}<div style='margin-top:18px;padding-top:14px;border-top:1px solid #E5E7EB'>{sig_html}</div>"


def _build_gmail_html(title, body, *, sender_name="", sender_email="", recipient_email="", logo_src=None, attachment_name=None, reply_to=None):
    content_html = render_preview_body_html(body)
    display_sender = sender_name or (sender_email.split("@")[0] if sender_email else "Nhà tuyển dụng")
    parts = [p for p in display_sender.split() if p]
    init = (parts[0][0] + parts[-1][0] if len(parts) >= 2 else (parts[0][:2] if parts else "HR")).upper()
    avatar_html = (
        f"<img src='{logo_src}' alt='Logo' style='max-height:40px;max-width:120px;object-fit:contain;border-radius:8px;border:1px solid #E5E7EB;padding:2px;background:#FFFFFF;display:block'>"
        if logo_src else
        f"<div style='width:40px;height:40px;border-radius:50%;background:#4285F4;color:#FFFFFF;font-weight:700;font-size:14px;line-height:40px;text-align:center'>{html_escape(init)}</div>"
    )
    att_html = ""
    if attachment_name:
        ext = (attachment_name.rsplit(".", 1)[-1].upper() if "." in attachment_name else "FILE")[:4]
        bg, fg = ("#FEE2E2", "#DC2626") if ext == "PDF" else (("#DBEAFE", "#1D4ED8") if ext in ("DOC", "DOCX") else ("#F1F5F9", "#475569"))
        att_html = (
            "<div style='padding:14px 22px;background:#F8FAFC;border-top:1px solid #E5E7EB'>"
            "<div style='font-size:12px;font-weight:700;color:#6B7280;margin-bottom:8px'>Tệp đính kèm</div>"
            f"<div style='display:inline-block;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:10px;padding:8px 12px;font-size:13px;color:#202124'>"
            f"<span style='display:inline-block;padding:2px 6px;border-radius:6px;background:{bg};color:{fg};font-size:11px;font-weight:800;margin-right:8px'>{html_escape(ext)}</span>"
            f"<strong>{html_escape(attachment_name)}</strong></div></div>"
        )
    displayed_email = reply_to or sender_email
    sender_email_html = (
        f" <span style='color:#6B7280;font-size:13px'>&lt;{html_escape(displayed_email)}&gt;</span>"
        if displayed_email else ""
    )
    brand = platform_brand_name()
    reply_footer_html = (
        "<div style='padding:12px 22px;background:#F8FAFC;border-top:1px solid #E5E7EB;font-size:12px;color:#64748B;line-height:1.5'>"
        f"Thư được gửi qua nền tảng <strong>{html_escape(brand)}</strong> thay mặt cho <strong>{html_escape(display_sender)}</strong>. "
        f"Khi nhấn <em>Trả lời (Reply)</em>, phản hồi sẽ được gửi trực tiếp tới <strong>{html_escape(reply_to)}</strong>."
        "</div>"
        if reply_to else ""
    )
    return (
        "<!doctype html><html><body style='margin:0;padding:16px;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;color:#202124'>"
        "<div style='max-width:640px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px;overflow:hidden'>"
        f"<div style='padding:18px 22px 14px;border-bottom:1px solid #E5E7EB;background:#F8FAFC'><div style='font-size:18px;font-weight:700;color:#202124;line-height:1.35'>{html_escape(title)}</div></div>"
        "<table role='presentation' width='100%' cellspacing='0' cellpadding='0' style='border-bottom:1px solid #F1F5F9'><tr>"
        f"<td style='padding:14px 12px 14px 22px;width:44px;vertical-align:middle'>{avatar_html}</td>"
        f"<td style='padding:14px 22px 14px 4px;vertical-align:middle'><div style='font-size:14px;color:#202124'><strong>{html_escape(display_sender)}</strong>{sender_email_html}</div>"
        f"<div style='font-size:12.5px;color:#6B7280;margin-top:2px'>Đến: {html_escape(recipient_email)}</div></td>"
        "</tr></table>"
        f"<div style='padding:20px 22px;font-size:14px'>{content_html}</div>"
        f"{att_html}"
        f"{reply_footer_html}"
        "</div></body></html>"
    )


def _send_via_resend(address, title, plain_body, html_doc, *, from_header, reply_to_header=None, file_attachment=None, logo_attachment=None, logo_cid=None):
    api_key = os.environ["RESEND_API_KEY"].strip()
    payload = {
        "from": from_header,
        "to": [address],
        "subject": title,
        "text": plain_body,
        "html": html_doc,
    }
    if reply_to_header:
        payload["reply_to"] = reply_to_header
    attachments = []
    if logo_attachment and logo_cid:
        logo_name, logo_mime, logo_bytes = logo_attachment
        attachments.append({
            "filename": logo_name,
            "content": base64.b64encode(logo_bytes).decode("ascii"),
            "content_type": logo_mime or "image/png",
            "content_id": logo_cid,
        })
    if file_attachment:
        att_name, att_mime, att_bytes = file_attachment
        attachments.append({
            "filename": att_name,
            "content": base64.b64encode(att_bytes).decode("ascii"),
            "content_type": att_mime or "application/octet-stream",
        })
    if attachments:
        payload["attachments"] = attachments
    try:
        resp = httpx.post(
            os.getenv("RESEND_API_URL", "https://api.resend.com/emails"),
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json=payload,
            timeout=15.0,
        )
    except (httpx.TimeoutException, httpx.ReadError):
        raise DeliveryError("Mất kết nối sau khi gọi API gửi thư (Resend); chưa xác định thư đã nhận hay chưa", "unknown", "uncertain", False)
    except httpx.HTTPError:
        raise DeliveryError("Chưa kết nối được dịch vụ gửi thư Resend")
    if 200 <= resp.status_code < 300:
        return
    if resp.status_code in (401, 403):
        raise DeliveryError("Xác thực Resend API thất bại. Kiểm tra RESEND_API_KEY và tên miền gửi.", kind="configuration", retryable=False)
    if resp.status_code in (400, 422):
        raise DeliveryError(f"Resend từ chối dữ liệu email ({resp.status_code})", kind="input", retryable=False)
    raise DeliveryError(f"Dịch vụ Resend tạm thời từ chối ({resp.status_code})", kind="temporary", retryable=True)


def _send_via_sendgrid(address, title, plain_body, html_doc, *, from_email, sender_name="", reply_to=None, file_attachment=None, logo_attachment=None, logo_cid=None):
    api_key = os.environ["SENDGRID_API_KEY"].strip()
    brand = platform_brand_name()
    clean_name = sanitize_header_text(sender_name, max_len=90)
    from_display = (
        (clean_name if (not brand or brand.casefold() in clean_name.casefold()) else f"{clean_name} qua {brand}")
        if clean_name else brand
    )
    payload = {
        "personalizations": [{"to": [{"email": address}]}],
        "from": {"email": from_email, "name": from_display},
        "subject": title,
        "content": [
            {"type": "text/plain", "value": plain_body},
            {"type": "text/html", "value": html_doc},
        ],
    }
    if reply_to:
        payload["reply_to"] = {"email": reply_to, **({"name": clean_name} if clean_name else {})}
    attachments = []
    if logo_attachment and logo_cid:
        logo_name, logo_mime, logo_bytes = logo_attachment
        attachments.append({
            "content": base64.b64encode(logo_bytes).decode("ascii"),
            "type": logo_mime or "image/png",
            "filename": logo_name,
            "disposition": "inline",
            "content_id": logo_cid,
        })
    if file_attachment:
        att_name, att_mime, att_bytes = file_attachment
        attachments.append({
            "content": base64.b64encode(att_bytes).decode("ascii"),
            "type": att_mime or "application/octet-stream",
            "filename": att_name,
            "disposition": "attachment",
        })
    if attachments:
        payload["attachments"] = attachments
    try:
        resp = httpx.post(
            os.getenv("SENDGRID_API_URL", "https://api.sendgrid.com/v3/mail/send"),
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json=payload,
            timeout=15.0,
        )
    except (httpx.TimeoutException, httpx.ReadError):
        raise DeliveryError("Mất kết nối sau khi gọi API gửi thư (SendGrid); chưa xác định thư đã nhận hay chưa", "unknown", "uncertain", False)
    except httpx.HTTPError:
        raise DeliveryError("Chưa kết nối được dịch vụ gửi thư SendGrid")
    if 200 <= resp.status_code < 300:
        return
    if resp.status_code in (401, 403):
        raise DeliveryError("Xác thực SendGrid API thất bại. Kiểm tra SENDGRID_API_KEY và Sender Authentication.", kind="configuration", retryable=False)
    if resp.status_code in (400, 422):
        raise DeliveryError(f"SendGrid từ chối dữ liệu email ({resp.status_code})", kind="input", retryable=False)
    raise DeliveryError(f"Dịch vụ SendGrid tạm thời từ chối ({resp.status_code})", kind="temporary", retryable=True)


def send_email(address, title, body, *, logo_attachment=None, logo_url=None, file_attachment=None, sender_name="", reply_to=None):
    provider = email_provider()
    if not email_enabled():
        raise DeliveryError(email_configuration_error(), kind="configuration", retryable=False)
    if not valid_email(address) or "\r" in title or "\n" in title:
        raise DeliveryError("Địa chỉ hoặc tiêu đề không hợp lệ", kind="input", retryable=False)
    if reply_to is not None and str(reply_to).strip():
        if "\r" in str(reply_to) or "\n" in str(reply_to) or not valid_email(str(reply_to).strip()):
            raise DeliveryError("Địa chỉ Reply-To không hợp lệ", kind="input", retryable=False)
        reply_to = str(reply_to).strip()
    else:
        reply_to = None
    from_email = platform_from_email()
    from_header = format_from_header(sender_name, from_email)
    reply_to_header = format_reply_to_header(reply_to, sender_name)
    plain_body = tpl_conv.render_body_plain(body)

    if provider in {"resend", "sendgrid"}:
        logo_cid_raw = (make_msgid(domain=from_email.split("@")[-1])[1:-1] if logo_attachment else None)
        logo_src = f"cid:{logo_cid_raw}" if logo_cid_raw else (html_escape(str(logo_url)) if logo_url else None)
        html_doc = _build_gmail_html(
            title, body,
            sender_name=sender_name,
            sender_email=from_email,
            recipient_email=address,
            logo_src=logo_src,
            attachment_name=file_attachment[0] if file_attachment else None,
            reply_to=reply_to,
        )
        if provider == "resend":
            _send_via_resend(
                address, title, plain_body, html_doc,
                from_header=format_from_utf8(sender_name, from_email),
                reply_to_header=reply_to,
                file_attachment=file_attachment,
                logo_attachment=logo_attachment,
                logo_cid=logo_cid_raw,
            )
        else:
            _send_via_sendgrid(
                address, title, plain_body, html_doc,
                from_email=from_email, sender_name=sender_name, reply_to=reply_to,
                file_attachment=file_attachment,
                logo_attachment=logo_attachment,
                logo_cid=logo_cid_raw,
            )
        return

    try:
        message = EmailMessage()
        message["From"] = from_header
        message["To"] = address
        if reply_to_header:
            message["Reply-To"] = reply_to_header
        message["Subject"] = title
        message["Date"] = formatdate(localtime=False, usegmt=True)
        message["Message-ID"] = make_msgid(domain=from_email.split("@")[-1])
        message.set_content(plain_body)
        logo_cid = make_msgid(domain=from_email.split("@")[-1]) if logo_attachment else None
        logo_src = f"cid:{logo_cid[1:-1]}" if logo_cid else (html_escape(str(logo_url)) if logo_url else None)
        html_doc = _build_gmail_html(
            title, body,
            sender_name=sender_name,
            sender_email=from_email,
            recipient_email=address,
            logo_src=logo_src,
            attachment_name=file_attachment[0] if file_attachment else None,
            reply_to=reply_to,
        )
        message.add_alternative(html_doc, subtype="html")
        if logo_attachment and logo_cid:
            _, logo_mime, logo_bytes = logo_attachment
            maintype, _, subtype = (logo_mime or "image/png").partition("/")
            message.get_payload()[-1].add_related(logo_bytes, maintype=maintype or "image", subtype=subtype or "png", cid=logo_cid)
        if file_attachment:
            att_name, att_mime, att_bytes = file_attachment
            maintype, _, subtype = (att_mime or "application/octet-stream").partition("/")
            message.add_attachment(att_bytes, maintype=maintype or "application", subtype=subtype or "octet-stream", filename=att_name)
    except ValueError:
        raise DeliveryError("Thông tin tiêu đề hoặc người gửi không hợp lệ", kind="configuration", retryable=False)
    attempted = False
    authenticating = False
    try:
        mode = os.getenv("SMTP_SECURITY", "starttls")
        if mode not in {"starttls", "ssl", "none"}:
            raise DeliveryError("SMTP_SECURITY không hợp lệ", kind="configuration", retryable=False)
        factory = smtplib.SMTP_SSL if mode == "ssl" else smtplib.SMTP
        connection = {"timeout": 15}
        if mode == "ssl":
            connection["context"] = ssl.create_default_context()
        with factory(os.environ["SMTP_HOST"], int(os.environ["SMTP_PORT"]), **connection) as client:
            if mode == "starttls":
                client.starttls(context=ssl.create_default_context())
            password = os.environ["SMTP_PASS"]
            if os.environ["SMTP_HOST"].strip().lower() == "smtp.gmail.com":
                password = "".join(password.split())
            authenticating = True
            client.login(os.environ["SMTP_USER"].strip(), password)
            authenticating = False
            attempted = True
            refused = client.send_message(message, to_addrs=[address])
            if refused:
                raise smtplib.SMTPRecipientsRefused(refused)
    except DeliveryError:
        raise
    except smtplib.SMTPAuthenticationError:
        raise DeliveryError("Đăng nhập SMTP thất bại. Với Gmail, kiểm tra địa chỉ gửi và Mật khẩu ứng dụng Google.",
                            kind="configuration", retryable=False)
    except ssl.SSLCertVerificationError:
        raise DeliveryError("Không xác minh được chứng chỉ TLS của máy chủ thư", kind="configuration", retryable=False)
    except smtplib.SMTPRecipientsRefused as error:
        temporary = any(int(code) < 500 for code, _ in error.recipients.values())
        raise DeliveryError("Máy chủ thư từ chối người nhận", kind="temporary" if temporary else "input", retryable=temporary)
    except smtplib.SMTPResponseException as error:
        temporary = error.smtp_code < 500
        raise DeliveryError(f"Máy chủ SMTP từ chối yêu cầu ({error.smtp_code})", kind="temporary" if temporary else "configuration", retryable=temporary)
    except (socket.timeout, TimeoutError, smtplib.SMTPServerDisconnected, OSError):
        if attempted:
            raise DeliveryError("Mất kết nối sau khi gọi gửi; chưa xác định máy chủ đã nhận hay chưa", "unknown", "uncertain", False)
        if authenticating:
            raise DeliveryError("Máy chủ ngắt kết nối trong bước đăng nhập SMTP. Kiểm tra Mật khẩu ứng dụng Google và kết nối mạng.",
                                kind="configuration", retryable=False)
        raise DeliveryError("Chưa kết nối được máy chủ SMTP")
    except smtplib.SMTPException:
        raise DeliveryError("Lỗi giao thức SMTP", "unknown" if attempted else "failed", "uncertain" if attempted else "temporary", not attempted)


def finalize(db, batch):
    states = [row.status for row in db.query(NotificationRecipient).filter_by(batch_id=batch.id)]
    batch.status = "processing" if any(s in {"queued", "sending"} for s in states) else (
        "completed" if all(s in SUCCESS for s in states) else "completed_with_errors")


def change_application_status(db, recipient, batch):
    application = db.query(JobApplication).filter_by(id=recipient.application_id).with_for_update().first()
    target = "acknowledged" if batch.action_type == "acknowledge" else "invited"
    if application and application.status != target:
        db.add(ApplicationStatusEvent(application_id=application.id, actor_id=batch.actor_id,
            from_status=application.status, to_status=target, notification_batch_id=batch.id))
        application.status = target


def process_batch(batch_id):
    with SessionLocal() as db:
        batch = db.get(NotificationBatch, batch_id)
        if not batch:
            return
        ids = [r.id for r in db.query(NotificationRecipient).filter_by(batch_id=batch_id, status="queued").order_by(NotificationRecipient.id)]
    for recipient_id in ids:
        with SessionLocal() as db:
            claimed = db.execute(update(NotificationRecipient).where(NotificationRecipient.id == recipient_id,
                NotificationRecipient.status == "queued").values(status="sending", attempt_count=NotificationRecipient.attempt_count + 1,
                updated_at=datetime.utcnow())).rowcount
            db.commit()
            if not claimed:
                continue
            row = db.get(NotificationRecipient, recipient_id)
            batch = db.get(NotificationBatch, batch_id)
            try:
                if batch.simulated and simulated() and row.address and row.address.lower().endswith("@fail.demo.local"):
                    raise DeliveryError("Giả lập lỗi tạm thời (chỉ để thử giao diện)")
                if batch.simulated and simulated() and row.address and row.address.lower().endswith("@timeout.demo.local"):
                    raise DeliveryError("Giả lập timeout; chưa xác định kết quả (chỉ để thử giao diện)", "unknown", "uncertain", False)
                if row.channel == "in_app":
                    user = db.get(User, row.user_id) if row.user_id else None
                    if not user or user.is_deleted or not user.is_active:
                        raise DeliveryError("Không có tài khoản ứng viên đang hoạt động", "missing_contact", "input", False)
                    if not db.query(UserNotification).filter_by(recipient_id=row.id).first():
                        db.add(UserNotification(user_id=user.id, recipient_id=row.id, title=row.title, body=row.body, simulated=batch.simulated))
                else:
                    quota = get_employer_email_quota(db, batch.actor_id)
                    if quota["limit"] > 0 and quota["used"] > quota["limit"]:
                        raise DeliveryError(
                            f"Tài khoản nhà tuyển dụng đã vượt hạn mức gửi {quota['limit']} email trong 24 giờ qua",
                            kind="quota",
                            retryable=False,
                        )
                    msg_meta = (batch.content or {}).get("message") or {}
                    sender_meta = (batch.content or {}).get("sender") or {}
                    logo_att = None
                    file_att = None
                    logo_url = msg_meta.get("logo_url") if msg_meta.get("include_company_logo") else None
                    if msg_meta.get("include_company_logo") and msg_meta.get("logo_attachment_id"):
                        la = db.get(NotificationAttachment, int(msg_meta["logo_attachment_id"]))
                        if la:
                            logo_att = (la.filename, la.content_type, la.file_blob)
                    if msg_meta.get("attachment_id"):
                        fa = db.get(NotificationAttachment, int(msg_meta["attachment_id"]))
                        if fa:
                            file_att = (fa.filename, fa.content_type, fa.file_blob)
                    actor = db.get(User, batch.actor_id) if batch.actor_id else None
                    if sender_meta.get("sender_name") or sender_meta.get("reply_to"):
                        s_name = sender_meta.get("sender_name") or ((actor.company_name or actor.full_name) if actor else "")
                        s_reply = sender_meta.get("reply_to")
                    else:
                        from src.models.job import JobPosting
                        job = db.get(JobPosting, batch.job_id) if batch.job_id else None
                        reply_field = (msg_meta.get("fields") or {}).get("reply_contact", "")
                        resolved = resolve_employer_sender(db, actor, job=job, reply_contact_field=reply_field)
                        s_name = resolved["sender_name"]
                        s_reply = resolved["reply_to"]
                    send_email(
                        row.address, row.title, row.body,
                        logo_attachment=logo_att, logo_url=logo_url, file_attachment=file_att,
                        sender_name=s_name, reply_to=s_reply,
                    )
                row.status = "sent"
                row.last_error = None
                row.error_kind = None
                row.retryable = False
                change_application_status(db, row, batch)
                db.commit()  # In-app message, delivery result and application event are atomic.
            except DeliveryError as error:
                db.rollback()
                row = db.get(NotificationRecipient, recipient_id)
                row.status, row.last_error, row.error_kind, row.retryable = error.status, str(error), error.kind, error.retryable
                row.updated_at = datetime.utcnow()
                db.commit()
            except Exception:
                db.rollback()
                row = db.get(NotificationRecipient, recipient_id)
                row.status = "unknown"
                row.last_error = "Không xác định kết quả sau xử lý; cần kiểm tra trước khi gửi lại"
                row.error_kind, row.retryable = "uncertain", False
                db.commit()
    with SessionLocal() as db:
        batch = db.get(NotificationBatch, batch_id)
        if batch:
            finalize(db, batch)
            db.commit()


def recover_interrupted(db):
    for batch in db.query(NotificationBatch).filter_by(status="processing").all():
        for row in db.query(NotificationRecipient).filter_by(batch_id=batch.id).all():
            if row.status == "sending":
                row.status, row.error_kind, row.retryable = "unknown", "uncertain", False
                row.last_error = "Dịch vụ khởi động lại khi đang gửi; cần kiểm tra kết quả"
            elif row.status == "queued":
                row.status, row.error_kind, row.retryable = "failed", "temporary", True
                row.last_error = "Dịch vụ khởi động lại trước khi gửi"
        db.flush()
        finalize(db, batch)
    db.commit()
