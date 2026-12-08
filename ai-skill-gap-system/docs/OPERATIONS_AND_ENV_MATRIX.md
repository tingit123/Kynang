# Ma Trận Biến Môi Trường (Env Matrix) & Sổ Tay Vận Hành (Operations Runbook)

## 1. Ma trận biến môi trường thực tế

| Biến | Loại | Bắt buộc (Prod) | Mặc định Dev | Quy tắc Validate (Prod) | Consumer | Cách xoay vòng (Rotate) |
|---|---|---|---|---|---|---|
| `APP_ENV` | Public | Có | `development` | Bắt buộc `production` | `core-api` (`config.py`) | Không đổi |
| `APP_STARTUP_DB_WRITES` | Public | Có | `true` | Bắt buộc `false` ở web | `core-api` (`main.py`) | Chạy `db-migrate` riêng |
| `ENABLE_API_DOCS` | Public | Không | `true` (dev) | `false` ở prod | `core-api` (`main.py`) | Restart `core-api` |
| `JWT_SECRET` | **Secret** | Có | dev-only fallback | >=32 chars, >=10 unique, không weak | `core-api` (`security.py`) | Đổi secret + restart (hủy session cũ) |
| `COOKIE_SECURE` | Public | Có | `false` | Bắt buộc `true` | `core-api` (`security.py`) | Restart `core-api` |
| `COOKIE_SAMESITE` | Public | Không | `lax` | `lax` (same-origin) hoặc `none` (cross-origin HTTPS) | `core-api` (`controller.py`) | Restart `core-api` |
| `CORS_ORIGINS` | Public | Có | localhost list | Exact `https://` list, không `*`, không `localhost` | `core-api` (`main.py`) | Restart `core-api` |
| `TRUSTED_PROXIES` | Public | Không | `127.0.0.1,::1` | IP/CIDR của Caddy proxy | `core-api` (`security.py`) | Restart `core-api` |
| `MYSQL_ROOT_PASSWORD` | **Secret** | Có | `rootpassword` | >=16 chars, độc lập | `mysql-db`, `backup_mysql.sh` | Đổi qua `ALTER USER` + cập nhật `.env.production` |
| `MYSQL_USER` / `MYSQL_PASSWORD` | Public / **Secret** | Có | `skillgap_user` | Non-root, >=16 chars, URL-encoded qua `URL.create` | `mysql-db`, `core-api`, `db-migrate` | `ALTER USER` trên MySQL trước, rồi cập nhật `.env.production` & restart |
| `CRAWLER_RECRUITMENT_INGEST_TOKEN` | **Secret** | Có | rỗng | >=24 chars, độc lập `JWT_SECRET` | `core-api`, `data-crawler` | Cập nhật cùng lúc trên cả 2 service |
| `AI_WORKER_API_TOKEN` | **Secret** | Có | rỗng | >=24 chars, độc lập `JWT_SECRET` & ingest token | `core-api`, `ai-nlp-worker` | Cập nhật cùng lúc trên cả 2 service |
| `GEMINI_API_KEY` / `GROQ_API_KEY` | **Secret** | Không | rỗng | Nếu để trống -> fallback Local ESCO/deterministic | `core-api` (`cv_analyzer`, `insights`) | Cập nhật `.env.production` + restart |
| `SMTP_HOST`..`SMTP_PASS` | Config / **Secret** | Không | rỗng | Nếu trống -> hiển thị disabled rõ, không fake | `core-api` (`notification_delivery.py`) | Cập nhật `.env.production` + restart |
| `NOTIFY_SIMULATE` / `DEMO_EMPLOYER_LOGIN` | Public | Có | `0` | Bắt buộc `0`/`false` ở prod | `core-api` (`config.py`) | Không bật ở prod |
| `API_DOMAIN` / `WEB_ORIGIN` / `CADDY_EMAIL` | Public | Có | — | FQDN / `https://` thật, không `example.com` | `caddy`, `core-api` | Reload Caddy + restart `core-api` |
| `PUBLIC_API_BASE` / `PUBLIC_AUTH_URL` | Public | Có (Vercel) | auto local | Không `localhost`/placeholder khi build prod | `frontend/build_vercel.mjs` | Rebuild & redeploy Vercel |

---

## 2. Giám sát tối giản & Healthchecks

- **Liveness:** `GET https://<API_DOMAIN>/health/live` -> `{"status":"alive"}` (HTTP 200).
- **Readiness:** `GET https://<API_DOMAIN>/health/ready` -> `{"status":"ready","database":"connected"}` (HTTP 200) hoặc HTTP 503 khi MySQL mất kết nối.
- **Kiểm tra container & tài nguyên trên VPS:**
  ```bash
  docker compose -p kynang-production -f ai-skill-gap-system/infra/production/compose.yml ps
  docker stats --no-stream
  df -h /var/lib/docker /var/backups/kynang
  ```
- **Kiểm tra tuổi bản sao lưu mới nhất:**
  ```bash
  ls -lh /var/backups/kynang/kynang_*.sql.gz | tail -n 5
  ```

---

## 3. Incident Triage (Xử lý sự cố nhanh)

1. **502 / 503 từ Caddy:**
   - Chạy `docker compose ... logs --tail=100 core-api caddy`.
   - Kiểm `core-api` có đang fail-fast do sai `.env.production` hoặc `mysql-db` unhealthy hay không.
2. **Lỗi đăng nhập / mất phiên cookie giữa Vercel và VPS:**
   - Kiểm tra `CORS_ORIGINS` khớp chính xác `https://<WEB_DOMAIN>` (không có dấu `/` cuối).
   - Nếu dùng Direct HTTPS API (`api.<domain>`): đảm bảo `COOKIE_SECURE=true` và `COOKIE_SAMESITE=none`.
   - Nếu dùng Same-Origin Proxy (`/api/*`): đảm bảo `COOKIE_SAMESITE=lax`.
3. **AI Provider trả 429 / 403 / timeout:**
   - Hệ thống tự fallback sang Local ESCO / deterministic analytics mà không làm sập API; kiểm tra hạn mức key hoặc tạm xóa key khỏi `.env.production` để chạy thuần local.
4. **Đầy ổ đĩa (`/var/lib/docker` hoặc `/var/backups/kynang`):**
   - Kiểm tra `df -h`, dọn image cũ bằng `docker image prune -f` (KHÔNG chạy `docker volume prune`!).
5. **Migration thất bại (`db-migrate` exit != 0):**
   - `core-api` sẽ không khởi động nhờ `depends_on: condition: service_completed_successfully`. Đọc log `db-migrate`, khôi phục backup nếu cần và rollback về `LAST_KNOWN_GOOD_SHA`.
