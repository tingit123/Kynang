"""Persisted in-app delivery and one-recipient SMTP. Never retries uncertainty automatically."""
import os
import re
import socket
import smtplib
import ssl
from datetime import datetime
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
from html import escape as html_escape

from sqlalchemy import update
from src.database import SessionLocal
from src.models.job import JobApplication
from src.models.user import User
from src.models.quick_hire import ApplicationStatusEvent
from src.models.notification import NotificationBatch, NotificationRecipient, UserNotification, NotificationAttachment
from src.services import template_converter as tpl_conv

SUCCESS = {"sent", "read"}
TERMINAL = SUCCESS | {"failed", "unknown", "missing_contact"}


def simulated():
    return os.getenv("NOTIFY_SIMULATE", "0") == "1"


def smtp_enabled():
    return not smtp_configuration_error()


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


def valid_email(value):
    return bool(value and re.fullmatch(r"[A-Za-z0-9._+\-]+@(?:[A-Za-z0-9\-]+\.)+[A-Za-z]{2,}", value))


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


def _build_gmail_html(title, body, *, sender_name="", sender_email="", recipient_email="", logo_src=None, attachment_name=None):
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
    sender_email_html = (
        f" <span style='color:#6B7280;font-size:13px'>&lt;{html_escape(sender_email)}&gt;</span>"
        if sender_email else ""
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
        "</div></body></html>"
    )


def send_email(address, title, body, *, logo_attachment=None, logo_url=None, file_attachment=None, sender_name=""):
    if not smtp_enabled():
        raise DeliveryError(smtp_configuration_error(), kind="configuration", retryable=False)
    if not valid_email(address) or "\r" in title or "\n" in title:
        raise DeliveryError("Địa chỉ hoặc tiêu đề không hợp lệ", kind="input", retryable=False)
    try:
        message = EmailMessage()
        message["From"] = os.environ["SMTP_FROM"]
        message["To"] = address
        message["Subject"] = title
        message["Date"] = formatdate(localtime=False, usegmt=True)
        message["Message-ID"] = make_msgid(domain=os.environ["SMTP_FROM"].split("@")[-1])
        message.set_content(tpl_conv.render_body_plain(body))
        logo_cid = make_msgid(domain=os.environ["SMTP_FROM"].split("@")[-1]) if logo_attachment else None
        logo_src = f"cid:{logo_cid[1:-1]}" if logo_cid else (html_escape(str(logo_url)) if logo_url else None)
        html_doc = _build_gmail_html(
            title, body,
            sender_name=sender_name,
            sender_email=os.environ.get("SMTP_FROM", ""),
            recipient_email=address,
            logo_src=logo_src,
            attachment_name=file_attachment[0] if file_attachment else None,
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
                    msg_meta = (batch.content or {}).get("message") or {}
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
                    s_name = (actor.company_name or actor.full_name) if actor else ""
                    send_email(row.address, row.title, row.body, logo_attachment=logo_att, logo_url=logo_url, file_attachment=file_att, sender_name=s_name)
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
