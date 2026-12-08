<div align="center">

# 🧠 Skill Lens Lab (Kynang / SkillGap AI)
### Hệ Thống Phân Tích & Phát Hiện Khoảng Cách Kỹ Năng Lao Động
**Việt Nam · Cần Thơ · 2026**

[![Python](https://img.shields.io/badge/Python-3.11-blue?logo=python)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.111-green?logo=fastapi)](https://fastapi.tiangolo.com)
[![Docker](https://img.shields.io/badge/Docker-Compose-blue?logo=docker)](https://docker.com)
[![MySQL](https://img.shields.io/badge/MySQL-8.0-orange?logo=mysql)](https://mysql.com)

</div>

---

## 📖 Giới Thiệu

**Skill Lens Lab** phân tích khoảng cách kỹ năng (Skill Gap = Demand − Supply) giữa tin tuyển dụng (JP) và hồ sơ ứng viên (CV) trên cơ sở dữ liệu hợp nhất MySQL `skill_intelligence`, kết hợp:

- 📊 **Dashboard Analytics & Xu hướng** theo ngành, địa bàn và kỳ báo cáo (2025–2026).
- 🤖 **Phân tích CV & Chatbot** hỗ trợ chế độ Local ESCO mặc định và tùy chọn Cloud LLM (Gemini / Groq) khi có sự đồng ý rõ ràng (`allow_external_llm`).
- 💼 **Tuyển dụng & Đối chiếu dẫn chứng CV**, tiến trình tuyển dụng, lọc nhanh và thông báo.
- 📚 **Quản trị khóa học** theo vai trò (Course Provider / Admin) với kiểm soát quyền sở hữu.

---

## 🗂️ Cấu Trúc Dự Án Thực Tế

```text
Kynang/
├── .github/workflows/ci.yml              ← CI Quality Gate (pytest, JS/Vercel build, MySQL 8 migration)
├── .github/dependabot.yml
└── ai-skill-gap-system/
    ├── docker-compose.yml                ← Môi trường phát triển Local (dev)
    ├── .env.example                      ← Mẫu biến môi trường Local
    ├── backend/
    │   ├── core-api-backend/             ← FastAPI Modular Monolith (src/modules/*, Dockerfile.prod)
    │   ├── ai-nlp-worker/                ← Worker đồng bộ Gap Metrics (X-AI-Worker-Token)
    │   └── data-crawler/                 ← Scheduler thu thập dữ liệu (X-Crawler-Ingest-Token)
    ├── frontend/
    │   ├── admin-web-dashboard/          ← Dashboard chính (HTML/CSS/JS + Chart.js)
    │   ├── auth-web/                     ← Cổng Đăng nhập / Đăng ký
    │   ├── build_vercel.mjs              ← Script build static artifact sạch cho Vercel
    │   └── vercel.json                   ← Cấu hình routing & security headers Vercel
    ├── database/
    │   └── init_docker/                  ← Snapshot MySQL khởi tạo local
    ├── infra/production/
    │   ├── compose.yml                   ← Docker Compose Production (Caddy + Private DB/API/Workers)
    │   ├── Caddyfile                     ← Reverse Proxy HTTPS & public route allowlist
    │   └── .env.production.example       ← Mẫu cấu hình Production (fail-fast)
    ├── scripts/deploy/                   ← preflight.py, deploy_vps.sh, backup_mysql.sh, restore_mysql.sh
    └── docs/                             ← Runbook VPS Linux, Vercel, Hostinger DNS, Operations
```

---

## 🚀 Chạy Nhanh Môi Trường Local (Development)

### 1. Clone dự án
```bash
git clone https://github.com/tingit123/Kynang.git
cd Kynang/ai-skill-gap-system
```

### 2. Tạo file `.env` local
```bash
cp .env.example .env
# Mở .env và đặt mật khẩu local (JWT_SECRET, MYSQL_ROOT_PASSWORD, MYSQL_PASSWORD, ...)
```

### 3. Khởi chạy bằng Docker Compose
```bash
docker compose up -d
```

| Dịch vụ (Local Dev) | URL |
|---|---|
| 🖥️ **Dashboard** | http://localhost:8080 |
| 🔐 **Auth Web** | http://localhost:8081 |
| ⚡ **Core API Docs (chỉ mở ở dev)** | http://localhost:8000/docs |

### 4. Tạo tài khoản Admin lần đầu (không tự seed mật khẩu mặc định)
```bash
docker compose exec core-api python src/scripts/create_admin.py
```

### 5. Dừng hệ thống an toàn (giữ nguyên dữ liệu DB)
```bash
docker compose stop
# Không chạy `docker compose down -v` nếu muốn bảo toàn dữ liệu MySQL!
```

---

## 🧪 Kiểm Thử (QA)

```bash
# Backend unit & security matrix (offline)
cd ai-skill-gap-system/backend/core-api-backend
PYTHONPATH=. APP_STARTUP_DB_WRITES=false pytest -v tests/test_security_matrix.py tests/test_employer_cleanup.py

# Frontend syntax & Vercel artifact build
cd ai-skill-gap-system/frontend
PUBLIC_API_BASE="" PUBLIC_AUTH_URL="/auth" node build_vercel.mjs
```

---

## 📦 Tài Liệu Triển Khai Production (Chưa Go-Live)

- [Triển khai VPS Linux (Docker Compose + Caddy + Backup/Rollback)](ai-skill-gap-system/docs/DEPLOYMENT_VPS_LINUX.md)
- [Triển khai Frontend (Vercel) & Cấu hình DNS (Hostinger)](ai-skill-gap-system/docs/DEPLOYMENT_VERCEL_AND_DNS.md)
- [Ma trận biến môi trường & Sổ tay vận hành](ai-skill-gap-system/docs/OPERATIONS_AND_ENV_MATRIX.md)
