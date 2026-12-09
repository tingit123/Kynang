# Kynang — Hướng Dẫn Vận Hành PC Server Một Click (V10)

## 1. Tổng Quan Kiến Trúc
- **Frontend công khai**: `https://skillgap.sbs` (Vercel production, chế độ `FULL_STACK`, không còn banner Frontend Preview).
- **API công khai cố định**: `https://api.skillgap.sbs` (Cloudflare Named Tunnel -> `http://127.0.0.1:18080`).
- **Backend chạy trên PC Windows**:
  - `caddy-pc` (`caddy:2.11.9-alpine`, chỉ mở loopback `127.0.0.1:18080`, chặn `/docs`, `/redoc`, `/openapi.json`, `/metrics`).
  - `core-api` (FastAPI non-root UID 10001, `read_only: true`, `APP_ENV=production`, `COOKIE_SECURE=true`).
  - `mysql-db` (`mysql:8.4.13.1` LTS, mạng riêng `db-net`, KHÔNG mở port công khai, dữ liệu bền vững trong volume `kynang_pc_mysql_data`).
  - `ai-nlp-worker` & `data-crawler` (chạy độc lập theo profile `nlp` / `crawler`, chia sẻ khóa `kynang_pc_heavy_locks`).
- **Tách biệt hoàn toàn**: project Compose riêng `kynang-pc-server`, KHÔNG xung đột VisualSVN (port 443), MySQL80 local (port 3306), hay MathVisionKid.

## 2. 7 File BAT Tại Thư Mục Gốc (`D:\Kynang\`)
| File | Chức năng | Ghi chú |
|---|---|---|
| `setupAll.bat` | Thiết lập lần đầu (mặc định dry-run; chạy `setupAll.bat --apply` để áp dụng) | Tạo `.env.pc-server` ngoài repo với ACL riêng, build image release một lần, cấu hình AC không sleep, tạo logon task |
| `startAll.bat` | **Khởi động toàn bộ chỉ với 1 lần double-click** | Kiểm tra Docker -> MySQL -> migrate (nếu có) -> API -> Caddy -> Cloudflare Tunnel -> kiểm tra `https://skillgap.sbs` -> mở Chrome. Không rebuild/reset DB/đổi URL |
| `statusAll.bat` | Xem trạng thái tức thời (chỉ đọc) | Hiển thị trạng thái Docker, DB, Local Gateway, Public API, Public Web và các container |
| `stopAll.bat` | Dừng an toàn dự án Kynang | Ghi `desired_state=STOPPED` để watchdog không tự bật lại. Giữ nguyên DB volume & backup. Không tắt Docker Desktop |
| `restartAll.bat` | Khởi động lại sạch | Gọi `stopAll` -> `startAll`, không rebuild và không xóa dữ liệu |
| `backupAll.bat` | Sao lưu MySQL nhất quán (`--single-transaction`) + SHA256 | Lưu tại `%LOCALAPPDATA%\KynangServer\backups\`, tự xoay vòng 14 ngày |
| `updateAll.bat` | Cập nhật bản phát hành mới có kiểm soát (`--apply`) | Backup -> Build SHA mới -> Migrate -> Healthcheck -> Commit qua `release_manager.py` |

## 3. Đường Dẫn Quan Trọng (Ngoài Git, Bảo Vệ ACL)
- Config & secrets: `%LOCALAPPDATA%\KynangServer\config\.env.pc-server`
- Tunnel token: `%LOCALAPPDATA%\KynangServer\config\tunnel.token`
- Trạng thái & khóa: `%LOCALAPPDATA%\KynangServer\state\`
- Nhật ký (redacted): `%LOCALAPPDATA%\KynangServer\logs\`
- Bản sao lưu DB: `%LOCALAPPDATA%\KynangServer\backups\`
- Hoàn nguyên cài đặt nguồn điện AC: `powershell -File ai-skill-gap-system\scripts\pc\Restore-PowerSettings.ps1`

## 4. Lưu Ý Vận Hành
- Máy PC cần được bật, cắm sạc (AC) và có Internet ổn định để `https://skillgap.sbs` kết nối được tới API trên PC.
- Sau khi `startAll.bat` hoàn tất, bạn có thể đóng cửa sổ CMD và trình duyệt Chrome — toàn bộ dịch vụ Docker & tunnel vẫn chạy nền ổn định.
- Khi cần chuyển sang VPS TENTEN 2 GB sau này, xem [TENTEN_VPS_2GB_DEPLOYMENT.md](file:///d:/Kynang/ai-skill-gap-system/docs/TENTEN_VPS_2GB_DEPLOYMENT.md).
