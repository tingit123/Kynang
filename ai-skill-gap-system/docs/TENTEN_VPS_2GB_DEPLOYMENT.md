# TENTEN Cloud VPS (2 GB RAM) + Vercel + Hostinger DNS — Production Deployment Runbook (V5)

**Ứng dụng:** Kynang / Skill Lens Lab (`ai-skill-gap-system/`)
**Ngày cập nhật:** 07/12/2026 | **Phạm vi:** Cloud VPS Linux 2 GB RAM (TENTEN Plan 2 tham chiếu: 2 vCPU / 2 GB RAM / 50 GB SSD) + Vercel Static Frontend + DNS Hostinger

---

## 1. Điều kiện tiên quyết bắt buộc (KHÔNG dùng Shared Hosting)
> **CẢNH BÁO:** Dịch vụ **SSD Hosting / Vibe Hosting / cPanel shared hosting** KHÔNG có quyền root/Docker daemon và **không thể chạy stack Docker của Kynang**. Bắt buộc phải là **Cloud VPS Linux thực** (khuyến nghị Ubuntu 24.04 LTS x86_64) có quyền SSH root/sudo.

Kiểm tra ngay sau khi đăng nhập SSH bằng script chỉ-đọc:
```bash
bash ai-skill-gap-system/scripts/deploy/check_host_resources.sh
```
Tiêu chuẩn tối thiểu: `MemTotal >= 1700 MiB`, đĩa trống `>= 15 GB`, kiến trúc `x86_64` (nếu ARM64 phải build đúng platform, không chạy emulation).

---

## 2. Kiến trúc Primary Topology & Ngân sách RAM 2 GB
```
Browser (HTTPS)
  ├── Static UI + /auth/* ──► Vercel (ai-skill-gap-system/frontend -> dist/)
  └── API /api/* ───────────► Caddy HTTPS (:443) trên TENTEN VPS
                                └── FastAPI core-api (1 worker, private edge-net)
                                      └── MySQL 8.0.40 (private db-net, KHÔNG publish 3306)
```

### Ngân sách RAM cứng đã cấu hình trong `infra/production/compose.yml`
| Service | Chế độ | `mem_limit` | `cpus` | `pids_limit` | Ghi chú |
| :--- | :--- | ---: | ---: | ---: | :--- |
| `mysql-db` (MySQL 8.0.40) | Thường trực | `576m` | `0.75` | `128` | `innodb_buffer_pool_size=160M`, `max_connections=25`, `performance_schema=OFF`, ACID durability giữ nguyên |
| `core-api` (FastAPI/Uvicorn) | Thường trực | `448m` | `0.85` | `128` | 1 worker, no `--reload`, `read_only: true`, `DB_POOL_SIZE=4`, `DB_MAX_OVERFLOW=2` |
| `caddy` (Caddy 2.8.4) | Thường trực | `64m` | `0.25` | `64` | Chỉ mở cổng `80`/`443`, auto TLS Let's Encrypt |
| **Tổng thường trực (hard cap)** | **Steady-state** | **1,088 MiB** | **1.85** | — | Chừa ~850–900 MiB cho Linux kernel, Docker daemon và burst |
| `db-migrate` | One-shot | `256m` | `0.50` | `64` | Chạy xong tự thoát trước khi `core-api` lên |
| `ai-nlp-worker` / `data-crawler` | `--profile workers` | `192m` mỗi job | `0.40` | `64` | **Chạy tuần tự theo lịch `flock`**, KHÔNG chạy song song cùng backup/migration trên 2 GB RAM |

> **Quan trọng:** Không build Docker image, không chạy `pytest`/Playwright/Trivy trực tiếp trên VPS 2 GB production. Build & scan trên máy dev Linux hoặc GitHub Actions CI, rồi đẩy image immutable tag theo Git SHA (cấm `:latest`).

---

## 3. Quy trình Bootstrap & Triển khai lần đầu (An toàn)

### Bước 1 — Dry-run & Bootstrap VPS (chạy bằng root/sudo trên Ubuntu 24.04)
```bash
# 1. Xem trước toàn bộ thay đổi (dry-run mặc định, không sửa hệ thống)
bash ai-skill-gap-system/scripts/deploy/bootstrap_tenten_vps.sh --with-swap

# 2. Chỉ chạy khi đã xác nhận đúng VPS Ubuntu sạch
sudo bash ai-skill-gap-system/scripts/deploy/bootstrap_tenten_vps.sh --apply --with-swap
```
*(Cài Docker Engine chính thức theo https://docs.docker.com/engine/install/ubuntu/ ; mở phiên SSH thứ 2 kiểm tra đăng nhập SSH key của user `deploy` TRƯỚC KHI bật `ufw enable` hoặc tắt SSH password.)*

### Bước 2 — Tạo `/opt/kynang/.env.production` (ngoài Git, `chmod 600`)
```bash
cp ai-skill-gap-system/infra/production/.env.production.example /opt/kynang/.env.production
chmod 600 /opt/kynang/.env.production
# Sinh 3 secret độc lập: openssl rand -hex 32
# Điền API_DOMAIN, WEB_ORIGIN, CORS_ORIGINS, CADDY_EMAIL, mật khẩu MySQL mạnh
python3 ai-skill-gap-system/scripts/deploy/preflight.py --env-file /opt/kynang/.env.production
```

### Bước 3 — Cấu hình DNS (tại nhà cung cấp DNS authoritative thực tế — kiểm tra NS trước)
| Record | Host | Target | Ghi chú |
| :--- | :--- | :--- | :--- |
| `A` | `api` | `<TENTEN_VPS_PUBLIC_IPV4>` | Trỏ trực tiếp IPv4 VPS; không bật proxy che TLS của Caddy |
| `CNAME` / `A` | `app` (hoặc `@`) | Theo đúng giá trị Vercel Dashboard cấp | Không hardcode IP Vercel cũ; giữ nguyên các bản ghi `MX`/`TXT`/`DKIM`/`DMARC` hiện có |

Kiểm tra phân giải DNS trước khi bật Caddy TLS:
```bash
dig +short A api.<your-domain>
```

### Bước 4 — Deploy Production Stack & Tạo Admin ban đầu
```bash
bash ai-skill-gap-system/scripts/deploy/deploy_vps.sh --env-file /opt/kynang/.env.production

# Tạo tài khoản Admin duy nhất qua stdin (không truyền mật khẩu qua CLI args)
docker compose -f ai-skill-gap-system/infra/production/compose.yml --env-file /opt/kynang/.env.production \
  exec -T core-api python src/scripts/create_admin.py --email admin@<your-domain> --password-stdin
```

### Bước 5 — Deploy Frontend trên Vercel
- **Root Directory:** `ai-skill-gap-system/frontend`
- **Build Command:** `node build_vercel.mjs`
- **Output Directory:** `dist`
- **Framework Preset:** `Other`
- **Environment Variables (Production):**
  - `PUBLIC_API_BASE=https://api.<your-domain>` *(nếu dùng direct API cross-origin: đặt `COOKIE_SAMESITE=none`, `COOKIE_SECURE=true` ở VPS)* **HOẶC** để trống `""` nếu cấu hình same-origin proxy `/api/*`.
  - `PUBLIC_AUTH_URL=/auth`

---

## 4. Lịch chạy tuần tự Workers & Backup (Chống OOM trên 2 GB RAM)
Dùng `flock` trong cron của user `deploy` để đảm bảo **không bao giờ chạy đồng thời** crawler, NLP worker và backup:
```cron
# Backup MySQL hàng ngày lúc 02:30 UTC (giữ 7 bản)
30 2 * * * /usr/bin/flock -n /tmp/kynang-bg.lock bash /opt/kynang/repo/ai-skill-gap-system/scripts/deploy/backup_mysql.sh /opt/kynang/.env.production >> /opt/kynang/backups/backup.log 2>&1

# Chạy 1 lượt crawler lúc 03:30 UTC
30 3 * * * /usr/bin/flock -n /tmp/kynang-bg.lock docker compose -f /opt/kynang/repo/ai-skill-gap-system/infra/production/compose.yml --env-file /opt/kynang/.env.production --profile workers run --rm data-crawler >> /opt/kynang/backups/crawler.log 2>&1
```

---

## 5. Khôi phục & Rollback nhanh
- **Test restore cô lập:** `bash ai-skill-gap-system/scripts/deploy/restore_mysql.sh <dump.sql.gz> <test_db_name>`
- **Rollback phiên bản API:** Đổi `RELEASE_SHA=<previous_good_sha>` trong `/opt/kynang/.env.production` và chạy lại `deploy_vps.sh`. *(Nếu có migration phá vỡ tương thích ngược, phải restore dump trước migration theo phê duyệt owner.)*
