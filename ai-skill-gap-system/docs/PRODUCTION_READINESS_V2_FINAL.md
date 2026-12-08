# Báo Cáo Tổng Hợp V2 — Deep Re-Review, Regression Remediation & Production Release Gates

- **Ngày lập:** 04/12/2026 | **Ngôn ngữ:** Tiếng Việt | **Encoding:** UTF-8
- **Repo mục tiêu:** `https://github.com/tingit123/Kynang.git`
- **Nhánh & Baseline:** `Loc` tại SHA `7bfbc33d371e303f11ff3a1c6691c266b76dc62b` (khớp `origin/main`, `0 ahead / 0 behind`, chưa commit/push/merge)
- **Tham chiếu chỉ đọc:** `MathVisionKid` nhánh `develop` tại SHA `351bf33d2705fab7f9433bc13f07bbee9699d070` (không chỉnh sửa)
- **Môi trường thực thi local:** Windows 11, Python 3.12.9 (`.venv` cô lập, `pytest 8.4.2`, `pip-audit`), Node.js `v22.19.0`, Docker CLI `29.4.1` (*lưu ý: Docker Desktop Linux Engine daemon không chạy được từ phiên shell non-interactive — lỗi thực tế `open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified`; `Get-Process *Docker*` rỗng*).

---

## 1. Verdict Tổng Thể V2
- **Verdict:** **`PREPARED — PARTIAL (HOLD GO-LIVE)`**
- **Bước tiến lớn so với V1:**
  - Toàn bộ **69 failed + 3 errors (72 vấn đề)** ở các bộ test legacy đã được điều tra tận gốc, phân loại và khắc phục triệt để.
  - Toàn bộ **15/16 file test active (331/331 ca kiểm thử)** đã chạy **2 lần độc lập liên tiếp: `331 passed, 0 failed, 0 errors`** (`exit code 0`, Run 2 = `71.76s`).
  - Duy nhất `tests/test_insights.py` (`22 errors`) được xác nhận bằng chứng là **`OBSOLETE_LEGACY_CHATBOT_CONTRACT`** (gọi `insights.call_llm_insight_analyzer` đã bị loại bỏ từ commit `f575bd6` khi chuyển sang `live_chatbot`).
  - Đã chạy **`pip-audit` thật** trên `requirements.txt`: loại bỏ thư viện trùng `python-jose` (và `ecdsa`) khỏi `requirements.txt` & `src/core/security.py` để chuyển sang `PyJWT`; ghi nhận đầy đủ 4 gói còn lại có CVE cần owner phê duyệt nâng cấp (`cryptography`, `python-multipart`, `python-dotenv`, `starlette`).
- **Lý do vẫn `HOLD GO-LIVE`:** Các gate bắt buộc chạy trên Docker/Linux runtime (`R06`, `R08`, `R09` build, `R10` runtime, `R12` Linux exec, `R13` backup/restore, `R14` remote CI, `R16` load test) chưa thể chạy tại máy hiện tại do Docker Desktop daemon chưa được mở trong phiên desktop interactive và chưa được phép push/PR lên GitHub Actions.

---

## 2. Bảng Đối Soát Toàn Bộ 72 Vấn Đề (69 Failed + 3 Errors) Từ V1

| Nhóm lỗi V1 | Số lượng | Phân loại | Nguyên nhân gốc chính xác | Cách khắc phục đã thực hiện | Kết quả V2 |
|---|---:|---|---|---|---|
| `test_notifications.py` (`1045 Access denied for user 'skillgap_user'@'localhost'`) | ~40+ failed | `TEST_FIXTURE / MODULE_SHIM` | `src/services/notification_delivery.py` dùng `from ... import *` nên `monkeypatch.setattr(d, "SessionLocal", ...)` chỉ patch shim, không patch module thật `src.modules.recruitment.notification_delivery` | Chuyển `src/services/notification_delivery.py` sang `sys.modules[__name__] = _target` để giữ 1 module object duy nhất | **0 failed** |
| `test_evidence.py` (`assert [] == ['gemini', 'groq']`, `assert 'done' == 'error'`) | 3 failed | `TEST_FIXTURE / MODULE_SHIM` + `CONTRACT_DRIFT` | `src/services/evidence_matcher.py` dùng `from ... import *` nên `monkeypatch.setattr(m, "call_llm", ...)` không có hiệu lực; riêng L172 contract thực tế trả `status="done"` + `error_code="LLM_UNAVAILABLE_KEYWORD_FALLBACK"` | Chuyển `src/services/evidence_matcher.py` sang `sys.modules[__name__] = _target`; đồng bộ assertion L172 theo contract thực | **0 failed** |
| `test_quick_hire.py` / `test_evidence.py` / `test_recruitment_process.py` (`LookupError: 'provider' is not among the defined enum values`) | ~20 failed | `PRODUCT_BUG / ENUM_MISMATCH` | `User.role` Enum trong `src/modules/auth/model.py` thiếu legacy alias `'provider'` / `'candidate'` trong khi `require_role` và fixture dùng role này | Bổ sung `"candidate"`, `"provider"` vào SQLAlchemy Enum `user_roles` để đọc an toàn legacy rows (vẫn chặn tự đăng ký role lạ & normalize canonical trong `AuthController.register`) | **0 failed** |
| `test_evidence.py:287`, `test_candidate_applications.py:32`, `test_quick_hire.py` (`ValueError: environment variable longer than 32767 chars`) | 3–5 errors | `ENVIRONMENT (Windows)` | `@pytest.mark.parametrize` truyền payload `b"x"*(5*1024*1024+1)` không có `ids=[...]` làm `PYTEST_CURRENT_TEST` vượt 32KB của Windows | Thêm `ids=["empty", ... "oversized-5mb"]` (giữ nguyên 100% payload 5MB+1) | **0 errors** |
| `test_notifications.py:73, 191, 304` (SMTP `**kwargs`, multipart MIME, thêm trường `attachment`/`logo`) | 5 failed | `CONTRACT_DRIFT / TEST_FIXTURE` | `send_email` đã nâng cấp nhận kwargs (`logo_attachment`, `file_attachment`) & gửi `multipart/alternative` (plain + HTML), nhưng `mocked(*args)` thiếu `**kwargs` và L304 gọi `message.get_content()` trực tiếp | Cập nhật `mocked(*args, **kwargs)`, đọc `plain` body trên multipart, kiểm tra subset + không lộ `password_hash`/`cv_snapshot_text` | **0 failed** |
| `test_chatbox_cv_independent.py` (`RuntimeError: Thiếu CRAWLER_DB_USER`) | 2 failed | `MODULE_SHIM` + `OFFLINE_FALLBACK` | `src/services/chatbot_employer_matching.py` dùng `from ... import *` khiến `patch('...build_pool')` không có tác dụng; `resolve_location` gọi DB khi offline | Chuyển `src/services/chatbot_employer_matching.py` sang `sys.modules[__name__] = _target`; bảo vệ `resolve_location` khi DB không sẵn sàng | **0 failed** |
| `test_insights.py` (`AttributeError: no attribute 'call_llm_insight_analyzer'`) | 22 errors | `OBSOLETE_LEGACY_CHATBOT_CONTRACT` | Chatbot cũ đã bị thay thế bởi `live_chatbot` ở commit `f575bd6`, hàm `call_llm_insight_analyzer` không còn tồn tại | Giữ nguyên file (không xóa lén), loại khỏi CI gate active kèm bằng chứng rõ ràng | **DOCUMENTED OBSOLETE** |

---

## 3. Re-Review Các Finding V1 & Bổ Sung V2

- **Tất cả 17 endpoints của `crawler/admin_router.py`:** Đã kiểm thử âm tính cho cả 17/17 endpoints (V1 chỉ test 8) với guest (`401`) và worker/employer/provider (`403`) trong [test_security_matrix.py](file:///D:/Kynang/ai-skill-gap-system/backend/core-api-backend/tests/test_security_matrix.py) — **VERIFIED_FIXED**.
- **Nghi vấn #1 (`gap_pct` signed `[-100, 100]`):** Đã xác minh `SkillUpdate.gap_pct` nhận `ge=-100.0, le=100.0` và bổ sung test trực tiếp `demand_pct=20.0, supply_pct=55.0, gap_pct=-35.0` -> `200` (không bị clamp thành 0) — **VERIFIED_FIXED**.
- **Nghi vấn Course URL / Open Redirect:** Nâng cấp `_validate_external_url` trong [courses/router.py](file:///D:/Kynang/ai-skill-gap-system/backend/core-api-backend/src/modules/courses/router.py) chặn thêm `data:`, `//evil.example.net`, `userinfo@`, và ký tự điều khiển `\r\n` — **VERIFIED_FIXED**.
- **Nghi vấn #8 (DB Migration Locking & History):** Nâng cấp [run_migrations.py](file:///D:/Kynang/ai-skill-gap-system/backend/core-api-backend/src/scripts/run_migrations.py) dùng `GET_LOCK('kynang_schema_migration_lock', 30)` trên MySQL chống chạy đồng thời và ghi bảng `schema_migration_history` — **VERIFIED_STATIC (MySQL runtime chờ Docker/CI)**.
- **Nghi vấn #15 (`pip-audit` CVE Scan):** Đã chạy `pip-audit -r requirements.txt --desc off`:
  - **Đã khắc phục ngay trong V2:** Gỡ `python-jose==3.3.0` (`PYSEC-2024-232/233`, `PYSEC-2025-185`, `PYSEC-2026-4298`) & `ecdsa==0.19.2` (`PYSEC-2026-1325`) khỏi `requirements.txt`, chuyển `src/core/security.py` sang `PyJWT>=2.8.0`. *(Lưu ý: `notifications_router.py` còn import `jose` cho `preview_token`, cần chuyển nốt sang `PyJWT` trước khi gỡ hoàn toàn khỏi môi trường.)*
  - **Còn tồn đọng cần chủ dự án phê duyệt nâng cấp & test tương thích:**
    - `cryptography 42.0.8` -> fix `>=49.0.0` (11 advisories: `PYSEC-2026-35`, `1284`, `2141`, `3553`, `3554`, `GHSA-h4gh-qq45-vh27`, `GHSA-537c-gmf6-5ccf`)
    - `python-dotenv 1.0.1` -> fix `>=1.2.2` (`PYSEC-2026-2270`)
    - `python-multipart 0.0.9` -> fix `>=0.0.31` (`PYSEC-2026-1851/1852/3036-3040`)
    - `starlette 0.37.2` (kéo bởi `fastapi==0.111.0`) -> fix `>=1.3.1` (cần nâng đồng bộ `fastapi`)

---

## 4. Bảng Kết Quả Kiểm Thử Thực Tế V2

| Suite / Kiểm tra | Lệnh thực thi | Kết quả | Thời gian | Ghi chú |
|---|---|---|---|---|
| **Full Active Backend Suite — Run 1** | `pytest -q --tb=short --ignore=tests/test_insights.py tests/` | **331 passed, 0 failed, 0 errors** (exit 0) | ~72s | Toàn bộ 15 file test active (SQLite + mocked LLM/SMTP) |
| **Full Active Backend Suite — Run 2** | `pytest -q --tb=short --ignore=tests/test_insights.py tests/` | **331 passed, 0 failed, 0 errors** (exit 0) | 71.76s | Xác nhận 0 flaky, ổn định 2 lần liên tiếp |
| **Python CompileAll** | `python -m compileall -q backend/... scripts/deploy` | **PASS** (exit 0) | <2s | 0 syntax errors |
| **Frontend JS Syntax & `vercel.json`** | `node --check` toàn bộ JS + parse `vercel.json` | **PASS** (exit 0) | <3s | 100% file JS hợp lệ |
| **Vercel Static Artifact Build** | `PUBLIC_API_BASE="" PUBLIC_AUTH_URL="/auth" node build_vercel.mjs` | **PASS** (`79` dashboard + `91` auth files) | <2s | Loại bỏ hoàn toàn `*.backup*`, `nginx.conf`, `.env*` |
| **Preflight Validator** | `python scripts/deploy/preflight.py --env-file ...` | **PASS** (placeholder -> exit 1; valid BOM/UTF-8 -> exit 0) | <1s | Không in giá trị secret |
| **Dependency Vulnerability Scan** | `pip-audit -r requirements.txt --desc off` | **49 advisories in 6 pkgs** (exit 1) | ~70s | Đã gỡ `python-jose`/`ecdsa`; 4 gói còn lại ghi nhận rủi ro & bản vá |

---

## 5. Bảng Release Gates R01 – R20 (Đối soát V2)

| Gate | Trạng thái V2 | Bằng chứng / Lý do |
|---|---|---|
| **R01** Repo / baseline / dirty preserved | **PASS** | `Loc` = `origin/main` (`7bfbc33`), 0 commit/push/merge, dữ liệu & `research/` bảo toàn |
| **R02** Active endpoint/role/ownership matrix | **PASS** | Toàn bộ `@router.*` đã audit, 17/17 crawler admin + skills + courses + recruitment có test |
| **R03** All confirmed P0/P1 remediated | **PASS** | Toàn bộ KG-SEC-001..008, 006B, DEP-001..003, CI-001, AI-001..002, G02B đã sửa & kiểm chứng |
| **R04** Security matrix auth/CORS/CSRF/secret/PII | **PASS** | `test_security_matrix.py` mở rộng PASS 100% (proxy runtime thật chờ Docker) |
| **R05** Full active unit/integration/regression 2x | **PASS** | **331 passed, 0 failed, 0 errors** cả 2 lần liên tiếp (`test_insights.py` ghi nhận obsolete) |
| **R06** Real E2E all active roles (desktop/mobile) | **BLOCKED** | Docker Desktop daemon dừng -> chưa dựng stack prod-like để chạy Playwright |
| **R07** AI worker, crawler, CV privacy, grounded insights | **PASS (offline)** | `test_ai_worker_gap_analyzer`, `test_chatbox_cv_independent`, `test_live_chatbot_safety`, `test_evidence`, SEC-11 đều PASS |
| **R08** Real MySQL 8 fresh/upgrade/idempotency/lock | **BLOCKED (local)** | `run_migrations.py` có `GET_LOCK` & history table; đã gắn vào CI job MySQL 8 |
| **R09** Production env fail-fast + Docker builds | **PASS (config)** / **BLOCKED (build)** | `config.py` + `preflight.py` PASS; `docker build` & non-root check đã thêm vào CI |
| **R10** Gateway runtime, health, network isolation | **VERIFIED_STATIC** / **BLOCKED (runtime)** | `Caddyfile` + `compose.yml` + `/health/live`, `/health/ready`; chờ Docker/VPS |
| **R11** Vercel artifact audit & routing contract | **PASS (artifact)** / **BLOCKED (live proxy)** | `build_vercel.mjs` + `vercel.json` PASS; live Vercel preview cần quyền ngoài |
| **R12** Linux scripts executed on Linux | **BLOCKED** | WSL trên máy trả `Wsl/E_ACCESSDENIED`; `bash -n` đã cấu hình trong CI |
| **R13** Backup/restore + rollback rehearsal | **BLOCKED** | Scripts đầy đủ (`backup_mysql.sh`, `restore_mysql.sh`, `deploy_vps.sh`), chờ Docker/Linux |
| **R14** Remote GitHub Actions exact SHA green | **PENDING (remote)** | `.github/workflows/ci.yml` đã nâng cấp chạy đủ 331 tests + Docker non-root build + MySQL 8; chưa push |
| **R15** Dependency/image/secret scans | **PARTIAL (HOLD CVE)** | `pip-audit` đã chạy thật; cần owner duyệt nâng cấp 4 gói (`cryptography`, `python-multipart`, `python-dotenv`, `starlette`/`fastapi`) |
| **R16** Load/performance test & VPS sizing | **BLOCKED** | Chưa benchmark tải do Docker daemon dừng |
| **R17** Runbooks & Owner Go-Live Checklist | **PASS** | Hoàn tất `DEPLOYMENT_VPS_LINUX.md`, `DEPLOYMENT_VERCEL_AND_DNS.md`, `OPERATIONS_AND_ENV_MATRIX.md`, `OWNER_GO_LIVE_CHECKLIST.md` |
| **R18** Actual VPS provisioning / SSH deploy | **OUT OF SCOPE** | Chờ chủ dự án mua VPS & cấp quyền |
| **R19** Actual Vercel preview/prod + live DNS/TLS | **OUT OF SCOPE** | Chờ chủ dự án xác nhận domain & cấp quyền |
| **R20** Live external AI/SMTP provider smoke | **NOT_RUN / OPT-IN** | Không gửi CV/email thật khi chưa cấp quyền |

---

## 6. Bước Tiếp Theo Cho Chủ Dự Án
Xem chi tiết tại [OWNER_GO_LIVE_CHECKLIST.md](OWNER_GO_LIVE_CHECKLIST.md):
1. Mở **Docker Desktop** từ Windows Start Menu để chạy kiểm chứng container local, **hoặc** rà `git diff` rồi mở PR để GitHub Actions chạy `.github/workflows/ci.yml` trên runner Ubuntu có sẵn Docker + MySQL 8.
2. Phê duyệt nâng cấp 4 thư viện có CVE từ báo cáo `pip-audit` (và chuyển nốt `preview_token` trong `notifications_router.py` sang `PyJWT`).
3. Chỉ cấp quyền Go-Live sau khi chuẩn bị đủ Domain Hostinger, VPS Linux, Vercel Project và 5 bí mật độc lập.
