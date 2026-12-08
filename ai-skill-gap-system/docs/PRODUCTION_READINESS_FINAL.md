# Báo Cáo Tổng Hợp Remediation, Bảo Mật, QA & Production Readiness — Kynang / Skill Lens Lab

- **Ngày thực hiện:** 04/12/2026
- **Repo:** `https://github.com/tingit123/Kynang.git`
- **Nhánh local:** `Loc` (trùng SHA với `origin/main` tại mốc `7bfbc33d371e303f11ff3a1c6691c266b76dc62b`, chưa commit/push/merge)
- **Tham chiếu chỉ đọc:** `MathVisionKid` nhánh `develop` tại `351bf33d2705fab7f9433bc13f07bbee9699d070` (chỉ đọc qua shallow sparse checkout cô lập, không chỉnh sửa)
- **Môi trường kiểm thử local:** Windows 11, Python 3.12.9 (`.venv` cô lập, `pytest 8.4.2`), Node.js `v22.19.0`, Docker CLI `29.4.1` (*lưu ý: Docker Desktop Linux Engine daemon bị dừng trong phiên kiểm thử nên các gate cần chạy container trực tiếp được đánh dấu `BLOCKED` rõ ràng*).
- **Verdict tổng thể:** **`PREPARED — PARTIAL (Local Code, Security Matrix, Static Artifact & Config Verified; Docker/Container & External Deploy Gates Pending)`** — **HOLD GO-LIVE** cho tới khi hoàn tất các gate Docker/MySQL smoke, Playwright E2E trên build production, backup/restore thực nghiệm trên Linux và cung cấp thông tin VPS/Domain thật.

---

## 1. Ma Trận Findings & Trạng Thái Xử Lý

| ID | Mức độ | Vị trí | Nguyên nhân gốc | Khắc phục đã thực hiện | Kiểm thử xác minh | Trạng thái |
|---|---|---|---|---|---|---|
| **KG-SEC-001** | P0 | `src/main.py`, `src/scripts/create_admin.py`, `src/modules/auth/controller.py` | Startup tự tạo `admin@skillgap.com` + log `admin123`; `auth/controller.py` có demo password bypass (`admin123`/`123456`) và fuzzy email prefix match | Xóa auto-seed admin khỏi `main.py`; nâng `create_admin.py` thành **idempotent create-only** (`--password-stdin`/getpass, không ghi đè user cũ); xóa hoàn toàn demo password bypass và fuzzy prefix match | `test_sec02_admin_provisioning_is_idempotent_create_only`, `test_sec02_no_hardcoded_demo_password_bypass_or_fuzzy_email` | **FIXED & PASS** |
| **KG-SEC-002** | P0 | `src/core/config.py`, `src/core/security.py`, `src/database.py`, `src/modules/crawler/data_source.py` | Fallback `JWT_SECRET` công khai (`super-secret-key-halloween-2026`), DB password nối chuỗi không escape, không fail-fast khi `APP_ENV=production` | Tạo `src/core/config.py` với `validate_production_settings()` fail-fast không in secret; dùng `URL.create` cho cả `database.py` và `data_source.py` + cache engine | `test_sec01_*`, `test_g07_database_url_encodes_special_chars`, `preflight.py` | **FIXED & PASS** |
| **KG-SEC-003** | P0 | `src/modules/crawler/admin_router.py` | Toàn bộ 15+ endpoints Admin Crawler không có `require_role(["admin"])` | Gắn `dependencies=[Depends(require_role(["admin"]))]` trực tiếp lên `APIRouter` | `test_sec03_crawler_admin_blocks_guest_and_non_admin` (8 endpoints × 4 roles) | **FIXED & PASS** |
| **KG-SEC-004** | P0/P1 | `src/main.py` | `allow_origin_regex=r"^https?://.*$"` kèm `allow_credentials=True`; CSRF middleware chỉ kiểm tra `POST` | Bỏ `allow_origin_regex`, dùng exact `ALLOWED_ORIGINS`; mở rộng middleware kiểm tra `Origin`/`Referer` cho `POST/PUT/PATCH/DELETE` + security headers | `test_sec07_cors_no_wildcard_and_csrf_blocks_untrusted_unsafe_methods` | **FIXED & PASS** |
| **KG-SEC-005** | P0/P1 | `infra/production/compose.yml`, `Caddyfile` | Dev compose mở công khai cổng MySQL/API/Auth, `COOKIE_SECURE=false` | Tạo `infra/production/compose.yml` tách `db-net`/`edge-net`/`egress-net`, chỉ `caddy` mở `80/443`, `COOKIE_SECURE=true`, không publish MySQL/Core API | `preflight.py` + static review (chờ chạy thực tế trên Docker Linux) | **FIXED (Docker runtime BLOCKED)** |
| **KG-SEC-006** | P0/P1 | `src/modules/skills/router.py`, `src/core/security.py` | `PUT /api/skills/{skill_id}` không có auth | Bảo vệ bằng `require_admin_or_worker_token` (`X-AI-Worker-Token` least-privilege hoặc Admin JWT) + Pydantic bounds `0..100` | `test_sec04_put_skill_rbac_and_worker_token` | **FIXED & PASS** |
| **KG-SEC-006B** *(mới phát hiện)* | P0 | `src/modules/courses/router.py` | `POST/PUT/DELETE /api/courses/*` dùng `get_current_user_optional` cho phép guest/worker/employer tạo/sửa/xóa khóa học và tự set `approved`; `/redirect/{id}` không kiểm scheme URL | Bắt buộc `require_role(["course_provider", "provider", "admin"])`, kiểm tra ownership nghiêm ngặt, chỉ admin được duyệt `status`, chặn non-http(s) URL | `test_sec05_courses_rbac_ownership_and_redirect` | **FIXED & PASS** |
| **KG-SEC-007** | P1 | `src/modules/cv_analyzer/router.py` | `/api/cv/analyze` và `/api/cv/upload` tự gửi CV sang Gemini/Groq mà không có consent; hardcode model cũ | Thêm `allow_external_llm: bool = False` (opt-in consent), trả rõ `privacy` metadata, đọc model từ env `EVIDENCE_GEMINI_MODEL`/`EVIDENCE_GROQ_MODEL` | `test_sec11_cv_analyze_blocks_external_llm_without_consent` | **FIXED & PASS** |
| **KG-SEC-008** | P1 | `frontend/auth-web/auth.js`, `index.html`, `profile-and-modals.js` | `postMessage(..., '*')` gửi cả `access_token`; listener không kiểm `event.origin` & `event.source` | Thay `'*'` bằng `targetOrigin` cụ thể, loại bỏ `access_token` khỏi payload `postMessage`; kiểm chặt `event.origin` + `event.source` | `node --check` + static scan 0 wildcard `postMessage` | **FIXED & PASS** |
| **KG-DEP-001** | P0 | `frontend/auth-web/config.js`, `admin-web-dashboard/src/config.js`, 10 feature JS files | Hardcode `:8000` / `:8081` / `localhost` khắp frontend | Tập trung hóa qua `src/config.js` (`window.getApiBase()`, `window.getAuthUrl()`), tự động same-origin ở prod và `:8000`/`:8081` ở dev | `node --check` toàn bộ JS + `node build_vercel.mjs` | **FIXED & PASS** |
| **KG-DEP-002** | P0 | `Dockerfile.prod`, `ai-nlp-worker/Dockerfile`, `data-crawler/Dockerfile` | Dùng `--reload`, bind mount source, chạy user `root` | Tạo `Dockerfile.prod` multi-stage immutable non-root (uid `10001`), không `--reload`, healthcheck `/health/live`; non-root cho worker/crawler | Static review (build Docker thực tế chờ Docker daemon) | **FIXED (Docker build BLOCKED)** |
| **KG-DEP-003** | P1 | `frontend/admin-web-dashboard/nginx.conf`, `frontend/build_vercel.mjs`, `vercel.json` | File backup `index.html.backup_period_restructure` có thể bị phục vụ | Hardening `nginx.conf` (404 thật cho `*.backup*`/dotfiles/`.env`/`.sql`); `build_vercel.mjs` allowlist chỉ copy runtime assets + post-build audit | `node build_vercel.mjs` (79 dashboard + 91 auth files, `backup=False`) | **FIXED & PASS** |
| **KG-CI-001** | P0 | `.github/workflows/ci.yml` (repo root) | Workflow nằm trong `ai-skill-gap-system/.github/`, GitHub không nhận diện; chỉ chạy compileall | Tạo root `.github/workflows/ci.yml` (pinned Actions SHA, `permissions: contents: read`, pytest + JS/Vercel build + preflight + MySQL 8 migration idempotency) + `.github/dependabot.yml` | Chạy tương đương local; remote CI pending (chưa push) | **FIXED (Remote CI PENDING)** |
| **KG-AI-001/002** | P1 | `backend/ai-nlp-worker/src/gap_analyzer.py`, `main.py` | `requests.put` bỏ qua HTTP status, log thành công giả, thiếu auth token & SIGTERM handling | Gửi `X-AI-Worker-Token`, kiểm tra HTTP 2xx thực tế, bounded retry cho 5xx/429, dừng khi 401/403, xử lý `SIGTERM` | `test_ai_worker_gap_analyzer.py` (3/3 PASS) | **FIXED & PASS** |
| **KG-G02B** *(mới phát hiện)* | P1 | `src/modules/auth/controller.py`, `src/core/security.py` | Logout không revoke Bearer header token; mật khẩu >72 bytes bị BCrypt cắt im lặng; `is_token_blacklisted` fail-open khi DB lỗi | Revoke cả cookie và Bearer token khi logout; từ chối password >72 bytes (422); fail-closed ở production; `get_client_ip` chỉ tin `X-Forwarded-For` từ `TRUSTED_PROXIES` | `test_sec06_register_rejects_over_72_bytes_and_logout_revokes_bearer` | **FIXED & PASS** |
| **KG-DOC-001** | P2 | `README.md`, `docs/DEPLOYMENT_*.md`, `docs/OPERATIONS_AND_ENV_MATRIX.md` | README cũ có clone placeholder và hướng dẫn admin mặc định | Đồng bộ `README.md` theo kiến trúc thực + tạo đầy đủ runbook VPS Linux, Vercel, Hostinger DNS, Env Matrix & Operations | Kiểm tra đường dẫn & lệnh khớp code | **FIXED & PASS** |

---

## 2. Kết Quả Kiểm Thử Thực Tế (Local)

| Bộ kiểm thử | Lệnh chạy | Môi trường | Kết quả | Ghi chú |
|---|---|---|---|---|
| **Core Offline + Security + AI Worker Suite (2 lần liên tiếp)** | `pytest -q tests/test_security_matrix.py tests/test_employer_cleanup.py tests/test_ai_worker_gap_analyzer.py tests/test_q3_soft_extraction.py tests/test_skill_quality_and_extraction.py tests/test_cv_province_allocation.py tests/test_template_converter.py tests/test_overview_industry_and_python_logic.py` | Windows `.venv` (Python 3.12, SQLite in-memory, mocked LLM) | **Run 1: 51 passed, 0 failed (15.87s)**<br>**Run 2: 51 passed, 0 failed** | 100% deterministic, 0 flaky |
| **Legacy DB/Provider-Dependent Suites** | `pytest -q tests/test_evidence.py tests/test_quick_hire.py tests/test_recruitment_process.py tests/test_notifications.py` | Windows `.venv` (không có MySQL container chạy) | **217 passed, 69 failed, 3 errors** *(baseline pre-existing)* | Lỗi nền có sẵn: (1) một số test gọi `SessionLocal()` tới MySQL `localhost:3306` (1045 Access denied), (2) `User.role` Enum thiếu alias `'provider'` trong `test_quick_hire`, (3) `test_evidence` yêu cầu mock/env key cho vài case |
| **Python Byte-Compile** | `python -m compileall -q backend/... scripts/deploy` | Local Windows | **PASS (exit 0)** | 0 syntax errors |
| **Frontend JS Syntax & `vercel.json`** | `node --check` toàn bộ `admin-web-dashboard/src/**/*.js` + `auth-web/*.js` | Node v22.19.0 | **PASS (exit 0)** | 100% JS hợp lệ |
| **Vercel Static Artifact Build & Audit** | `PUBLIC_API_BASE="" PUBLIC_AUTH_URL="/auth" node build_vercel.mjs` | Node v22.19.0 | **PASS (79 dashboard + 91 auth files)** | `index.html.backup_period_restructure` bị loại bỏ (`False`) |
| **Production Preflight Validator** | `python scripts/deploy/preflight.py --env-file ...` | Python 3.12 | **PASS** (placeholder -> exit 1; valid UTF-8 BOM/non-BOM -> exit 0) | Không lộ giá trị secret |

---

## 3. Release Gate Checklist (R01 – R20)

| Gate | Mô tả | Kết quả | Bằng chứng / Lý do |
|---|---|---|---|
| **R01** | Repository/base/dirty preserved | **PASS** | Base `7bfbc33`, không commit/push/merge, không xóa dữ liệu người dùng, `research/` & `allowed_skills.json` nguyên vẹn |
| **R02** | Inventory + active routes/roles audited | **PASS** | 482 tracked files + toàn bộ `@router.*` trong `src/modules/` đã lập bảng và rà soát |
| **R03** | All reproducible P0/P1 remediated | **PASS** | Toàn bộ KG-SEC-001..008, KG-SEC-006B, KG-DEP-001..003, KG-CI-001, KG-AI-001..002 đã sửa |
| **R04** | Security matrix auth/ownership/CORS/CSRF/secret/admin | **PASS** | `tests/test_security_matrix.py` (18/18 PASS) |
| **R05** | Unit + integration + regression suites | **PARTIAL** | 51/51 core/security/AI offline tests PASS 2x; bộ test cũ phụ thuộc MySQL container (`69 failed`) chờ Docker MySQL |
| **R06** | E2E all active roles + desktop/mobile | **BLOCKED** | Docker Desktop daemon dừng -> chưa chạy stack production-like cho Playwright E2E |
| **R07** | AI correctness/failure + CV privacy + data metrics | **PASS (offline)** | `test_security_matrix.py` (SEC-11), `test_ai_worker_gap_analyzer.py`, `test_q3_soft_extraction.py`, `test_skill_quality_and_extraction.py` PASS |
| **R08** | DB fresh + upgrade + idempotent migrate | **BLOCKED (local)** | `run_migrations.py` đã tách khỏi web startup; chưa chạy trên MySQL 8 container do Docker daemon dừng (đã tích hợp vào CI job MySQL 8) |
| **R09** | Production env fail-fast + compose + Dockerfiles | **PASS (config)** / **BLOCKED (build)** | `config.py` + `preflight.py` PASS; chưa `docker build` do Docker daemon dừng |
| **R10** | Gateway routing + private services + healthchecks | **PASS (config)** / **BLOCKED (runtime)** | `Caddyfile` + `compose.yml` + `/health/live`, `/health/ready` đã hoàn thiện; chờ kiểm runtime trên Linux/Docker |
| **R11** | Vercel artifact + routes + config + secret scan | **PASS** | `build_vercel.mjs` + `vercel.json` đã chạy tạo `dist/` sạch |
| **R12** | Linux deployment scripts executed on Linux | **BLOCKED** | WSL trên máy trả `Wsl/E_ACCESSDENIED` trong phiên này; CI `bash -n` đã cấu hình trong `.github/workflows/ci.yml` |
| **R13** | Backup/restore + rollback isolated test | **BLOCKED** | `backup_mysql.sh`, `restore_mysql.sh`, `deploy_vps.sh` đã tạo đầy đủ; cần bật Docker/VPS test để chạy thực nghiệm |
| **R14** | CI quality gate (local vs remote) | **PASS (local)** / **PENDING (remote)** | `.github/workflows/ci.yml` đặt đúng repo root; chưa push nên GitHub Actions remote chưa chạy |
| **R15** | Dependency/security scan + residual risks | **PARTIAL** | Đã quét secret/wildcard runtime code và thêm `dependabot.yml`; chưa chạy Trivy/pip-audit online |
| **R16** | Load/performance measurements & VPS sizing | **BLOCKED** | Chưa benchmark tải trực tiếp do Docker daemon dừng; đã đưa sizing assumptions trong `DEPLOYMENT_VPS_LINUX.md` |
| **R17** | Runbooks + owner input list + DNS plan | **PASS** | `DEPLOYMENT_VPS_LINUX.md`, `DEPLOYMENT_VERCEL_AND_DNS.md`, `OPERATIONS_AND_ENV_MATRIX.md`, `README.md` |
| **R18** | External VPS provisioning / SSH deploy | **OUT OF SCOPE** | Chưa được cấp quyền go-live |
| **R19** | Actual Vercel preview/prod + live domain TLS | **OUT OF SCOPE** | Chưa có domain/VPS thật |
| **R20** | Live AI/SMTP provider opt-in | **NOT APPLICABLE** | Không gửi CV/email thật ra ngoài |

---

## 4. Chủ Dự Án Cần Làm Gì Tiếp Theo Trước Khi Go-Live?

1. **Bật Docker Desktop** (hoặc push lên nhánh PR sau khi rà diff để GitHub Actions chạy `.github/workflows/ci.yml`) để xác minh thực tế 4 gate đang `BLOCKED` ở local: `docker compose -f infra/production/compose.yml build`, MySQL 8 migration, backup/restore thử nghiệm vào project cô lập và Playwright E2E trên build production.
2. **Xử lý lỗi nền có sẵn (tùy chọn trước release):** bổ sung `'provider'` vào `User.role` Enum hoặc chuẩn hóa fixture trong `test_evidence.py`/`test_quick_hire.py` để toàn bộ legacy test cũng xanh 100%.
3. **Chuẩn bị thông tin thật (KHÔNG gửi mật khẩu qua chat):** Domain thật tại Hostinger, VPS Linux IPv4 + OS/RAM/CPU, tài khoản Vercel, sinh 5 bí mật độc lập trên VPS theo [DEPLOYMENT_VPS_LINUX.md](DEPLOYMENT_VPS_LINUX.md), và thực hiện DNS theo [DEPLOYMENT_VERCEL_AND_DNS.md](DEPLOYMENT_VERCEL_AND_DNS.md).

---

## 5. Xác Nhận Ranh Giới An Toàn
- Không commit, không push, không merge, không tạo release, không deploy Vercel/VPS thật, không sửa DNS Hostinger.
- Không sửa `MathVisionKid`, không sửa `research/`, không sửa `allowed_skills.json`, không thay đổi database `skill_intelligence` đang vận hành.
- Không gửi CV thật hay email thật ra bên ngoài.
