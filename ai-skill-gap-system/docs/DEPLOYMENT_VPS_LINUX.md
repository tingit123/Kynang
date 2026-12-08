# Hướng Dẫn Triển Khai Backend & MySQL Trên VPS Linux (Production)

> **Lưu ý:** Tài liệu này phục vụ giai đoạn **GO-LIVE có kiểm soát** sau khi chủ dự án đã mua VPS Linux (Ubuntu 22.04/24.04 LTS hoặc Debian 12, kiến trúc `amd64` hoặc `arm64`) và xác nhận tên miền. Không chạy các lệnh này trên máy local phát triển.

---

## 1. Kiến trúc triển khai (Topology A — Khuyến nghị)

```text
Người dùng -> https://<WEB_DOMAIN> (Vercel: Dashboard + /auth/)
           -> https://<API_DOMAIN> (Caddy 80/443 trên VPS Linux)
           -> core-api:8000 (private edge-net + db-net, non-root)
           -> mysql-db:3306 (private db-net ONLY, named volume mysql_prod_data)
           -> ai-nlp-worker / data-crawler (private, least-privilege tokens)
```

- **Chỉ mở cổng `80/tcp`, `443/tcp` và `SSH` (giới hạn IP nếu có thể)** trên Firewall nhà cung cấp VPS và UFW.
- **Tuyệt đối KHÔNG publish cổng `3306`, `3307`, `8000`, `8080`, `8081`** ra internet. Trong `infra/production/compose.yml`, chỉ duy nhất container `caddy` bind `80:80` và `443:443`.

---

## 2. Khuyến nghị cấu hình VPS (Sizing Assumptions)

| Mức tải dự kiến | vCPU | RAM | Disk (SSD) | Ghi chú |
|---|---|---|---|---|
| Khởi đầu / Pilot (<= 50 người dùng đồng thời) | 2 vCPU | 4 GB | 40 GB | Đủ cho MySQL 8.0 + FastAPI + Tesseract OCR + Caddy + 14 ngày backup |
| Tăng trưởng (50–200 người dùng đồng thời) | 4 vCPU | 8 GB | 80 GB | Khuyến nghị bật swap 2 GB nếu chạy OCR song song |

*Lưu ý: Đây là ước tính kỹ thuật dựa trên stack MySQL 8.0 + Python/Tesseract; cần đo lại p95/RAM thực tế trên VPS thật sau khi lên staging.*

---

## 3. Chuẩn bị VPS Linux sạch

1. **Cập nhật OS & tạo user deploy không dùng root:**
   ```bash
   sudo apt-get update && sudo apt-get upgrade -y
   sudo adduser --disabled-password --gecos "" deploy
   sudo usermod -aG sudo deploy
   # Chép SSH public key của owner sang /home/deploy/.ssh/authorized_keys (chmod 600)
   # Chỉ tắt PasswordAuthentication và PermitRootLogin SAU KHI đăng nhập thử bằng SSH key thành công và có console recovery của nhà cung cấp VPS.
   ```

2. **Cài đặt Docker Engine & Docker Compose v2 theo tài liệu chính thức:**
   - Thực hiện theo https://docs.docker.com/engine/install/ cho đúng distro/arch của VPS.
   - Thêm user `deploy` vào nhóm `docker`: `sudo usermod -aG docker deploy` (lưu ý: quyền nhóm `docker` tương đương root, chỉ cấp cho tài khoản deploy được kiểm soát).

3. **Cấu hình tường lửa (UFW + Cloud Firewall):**
   ```bash
   sudo ufw default deny incoming
   sudo ufw default allow outgoing
   sudo ufw allow OpenSSH
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw enable
   ```
   *Lưu ý Docker & UFW:* Docker có thể bypass UFW với các cổng được `ports:` publish. Do `infra/production/compose.yml` KHÔNG publish cổng MySQL/Core API/Worker, các dịch vụ nội bộ được cô lập ở tầng Docker network (`db-net`, `edge-net`).

4. **Tạo thư mục triển khai & sao lưu:**
   ```bash
   sudo mkdir -p /opt/kynang /var/backups/kynang
   sudo chown -R deploy:deploy /opt/kynang /var/backups/kynang
   chmod 700 /var/backups/kynang
   ```

---

## 4. Lấy mã nguồn theo Commit SHA cố định & tạo `.env.production`

```bash
cd /opt/kynang
git clone https://github.com/tingit123/Kynang.git repo
cd repo
git checkout <APPROVED_COMMIT_SHA>

cp ai-skill-gap-system/infra/production/.env.production.example /opt/kynang/.env.production
chmod 600 /opt/kynang/.env.production
```

Sinh 5 bí mật **độc lập** trực tiếp trên VPS (KHÔNG dán vào chat/Git):
```bash
openssl rand -hex 32   # -> JWT_SECRET
openssl rand -hex 24   # -> CRAWLER_RECRUITMENT_INGEST_TOKEN
openssl rand -hex 24   # -> AI_WORKER_API_TOKEN
openssl rand -base64 24 # -> MYSQL_ROOT_PASSWORD
openssl rand -base64 24 # -> MYSQL_PASSWORD (và CRAWLER_DB_PASSWORD)
```

Chỉnh `/opt/kynang/.env.production` với `RELEASE_SHA=<APPROVED_COMMIT_SHA>`, `API_DOMAIN`, `WEB_ORIGIN`, `CORS_ORIGINS`, `CADDY_EMAIL` và các bí mật vừa tạo.

---

## 5. Preflight, Build, Migrate & Khởi chạy

```bash
cd /opt/kynang/repo

# 1. Dry-run kiểm tra cấu hình (fail-fast, không in secret)
ENV_FILE=/opt/kynang/.env.production bash ai-skill-gap-system/scripts/deploy/deploy_vps.sh --dry-run

# 2. Triển khai đầy đủ: preflight -> backup (nếu có DB) -> build -> db-migrate -> up --wait -> smoke
ENV_FILE=/opt/kynang/.env.production bash ai-skill-gap-system/scripts/deploy/deploy_vps.sh
```

---

## 6. Khởi tạo tài khoản Admin lần đầu (One-Time Create-Only)

Hệ thống **không tự tạo** tài khoản `admin@skillgap.com` mặc định ở production. Tạo Admin duy nhất một lần qua lệnh tương tác:
```bash
docker compose -p kynang-production \
  -f ai-skill-gap-system/infra/production/compose.yml \
  --env-file /opt/kynang/.env.production \
  exec core-api python src/scripts/create_admin.py
```

---

## 7. Kiểm tra sức khỏe, Backup/Restore & Rollback

- **Healthcheck từ ngoài qua HTTPS (sau khi trỏ DNS):**
  ```bash
  curl -fsS https://<API_DOMAIN>/health/live
  curl -fsS https://<API_DOMAIN>/health/ready
  # Xác nhận /docs và /openapi.json trả 404:
  curl -i https://<API_DOMAIN>/docs
  ```
- **Sao lưu MySQL định kỳ (cron/systemd timer hàng ngày 02:00 UTC):**
  ```bash
  ENV_FILE=/opt/kynang/.env.production bash ai-skill-gap-system/scripts/deploy/backup_mysql.sh
  ```
- **Khôi phục thử vào môi trường cô lập (KHÔNG trỏ vào production khi đang test):**
  ```bash
  bash ai-skill-gap-system/scripts/deploy/restore_mysql.sh \
    --archive /var/backups/kynang/kynang_<TIMESTAMP>.sql.gz \
    --target-project kynang-restore-test \
    --env-file /opt/kynang/.env.restore-test \
    --confirm-restore
  ```
- **Rollback về phiên bản trước:**
  ```bash
  cd /opt/kynang/repo
  git checkout <LAST_KNOWN_GOOD_SHA>
  # Cập nhật RELEASE_SHA=<LAST_KNOWN_GOOD_SHA> trong /opt/kynang/.env.production
  ENV_FILE=/opt/kynang/.env.production bash ai-skill-gap-system/scripts/deploy/deploy_vps.sh
  ```
