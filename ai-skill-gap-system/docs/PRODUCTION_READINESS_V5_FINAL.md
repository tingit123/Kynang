# PRODUCTION READINESS REPORT — KYNANG / SKILL LENS LAB (V5 FINAL)

**Ngày lập:** 07/12/2026 | **Phiên bản:** V5 (TENTEN Cloud VPS 2 GB RAM + Vercel + Hostinger DNS)
**Kết luận một dòng (VERDICT):** **`CODE_VERIFIED (LOCAL_RUNTIME_QUALIFICATION BLOCKED ON DOCKER DAEMON — HOLD GO-LIVE)`**

---

## 1. Candidate Provenance & Source Fingerprint (Frozen)
- **Repository:** `https://github.com/tingit123/Kynang.git` (`ai-skill-gap-system/`)
- **Branch / HEAD:** `Loc` @ `bb732b87ec528a01d409f4879fe42687cb612dde` (đi trước `origin/main` `7bfbc33d371e303f11ff3a1c6691c266b76dc62b` 16 commit; local chưa commit/push)
- **Full Source Manifest (`docs/evidence/v5/manifest.json`):** `353` file nguồn/cấu hình/script/test/CI (loại trừ `.git`, `venv`, `node_modules`, `dist/`, `docs/evidence/`, `.env*`, dumps, logs, `research/`)
- **`manifest_sha256`:** `5f966966761bf22c04eae70e3119c4fe39fc7052a779d7c964222e348bc6dac7`
- **`tracked_diff_sha256`:** `01d9fd231316e2ec60348cd441c420244c467af59f73a7a583ecd62e9d082869`

---

## 2. Những lỗi tái hiện & đã sửa trong V5 (Delta V4 → V5)
| ID | Mức độ | Vị trí | Nguyên nhân gốc & Bản sửa | Kiểm chứng hồi quy |
| :--- | :--- | :--- | :--- | :--- |
| `V5-SEC-01` | **P1** | `frontend/.../auth/profile-and-modals.js` | Modal login/register thiếu `credentials: 'include'` và vẫn ghi JWT vào `localStorage` (`access_token`/`token`). Đã bật `credentials: 'include'`, gỡ `localStorage.setItem` và dọn key legacy. | `test_frontend_static_security_invariants` PASS |
| `V5-SEC-02` | **P1** | `backend/.../cv_analyzer/router.py` | Gửi text CV lên cloud LLM chưa mask trực tiếp PII (email/SĐT/CCCD). Đã thêm `_redact_cv_pii()` che `[EMAIL_REDACTED]`, `[PHONE_REDACTED]`, `[ID_REDACTED]` trước mọi outbound cloud LLM prompt; giữ nguyên backend `allow_external_llm: bool = False` mặc định. | `test_cv_cloud_prompt_redacts_pii_before_outbound_call` PASS |
| `V5-SEC-03` | **P1** | `sync_survey.py`, `sync_employer_survey.py` | Hardcode mật khẩu `skillgap_pass`, `127.0.0.1:3307`, DB cũ `skillgap_db` và đường dẫn `D:\Kynang\...`; `sync_employer_survey.py` import `pandas` top-level. Đã chuyển sang biến môi trường fail-fast, bắt buộc URL HTTPS, hỗ trợ `--dry-run` / `--max-batch`, lazy import `pandas`. | `test_sync_scripts_fail_fast_without_secrets_and_require_https` PASS |
| `V5-SEC-04` | **P1** | `portal-view.html`, `public-layout.html`, `topbar.html`, `auth/modals.html` | Gỡ sạch toàn bộ nút/dropdown **Đổi Role / Demo Role** trên giao diện; xác nhận route `POST /api/auth/demo/employer` không tồn tại trong FastAPI `app.routes`. | `test_demo_employer_route_absent_from_app_and_openapi` + `test_frontend_static_security_invariants` PASS |
| `V5-BUG-01` | **P2** | `frontend/.../employers/ranking.js` | Gọi `/api/dashboard/employers` thiếu `window.getApiBase()` gây lỗi port trên local dev `:8080`. Đã chuẩn hóa dùng `window.getApiBase()`. | `node --check` + `build_vercel.mjs` PASS |
| `V5-BUG-02` | **P2** | `frontend/.../dashboard/charts-and-shifts.js`, `filters-and-live-sync.js` | Bảng xu hướng chỉ gọi `renderYearShiftData()` với dữ liệu mặc định cũ có `(số lượng)` thay vì gọi `initYearShiftSection()` lấy API sống. Đã đồng bộ API thật & bỏ `(số lượng)`. | `node --check` + `build_vercel.mjs` PASS |
| `V5-INFRA-01` | **P1** | `infra/production/compose.yml`, `backend/.../database.py` | Chưa có hard `mem_limit`/`cpus`/`pids_limit` và tuning cho **TENTEN Cloud VPS 2 GB RAM**. Đã chốt hard cap steady-state **1,088 MiB** (`mysql-db` 576m + `core-api` 448m + `caddy` 64m), MySQL InnoDB 160M / `max_connections=25` / `performance_schema=OFF`, SQLAlchemy pool `4+2`, đưa `ai-nlp-worker` & `data-crawler` sang `profiles: ["workers"]` chạy tuần tự bằng `flock`. | `docker compose --profile workers config --quiet` (exit 0) |

---

## 3. Kết quả kiểm thử & Supply-Chain Audit trên Candidate V5
- **Backend Regression 0-ignore (clean `.venv_v3`, Python 3.12.9, pytest 9.2.0):**
  - Run 1 (`docs/evidence/v5/pytest_v5_run1.xml`): **352 passed, 0 failed, 0 errors, 0 skipped** (`77.18s`, `exit 0`)
  - Run 2 (`docs/evidence/v5/pytest_v5_run2.xml`): **352 passed, 0 failed, 0 errors, 0 skipped** (`69.58s`, `exit 0`)
- **Fresh V5 Dependency Audit (`docs/evidence/v5/pip_audit_v5.json`):**
  - `pip check`: `No broken requirements found.`
  - `pip-audit`: **`No known vulnerabilities found`** (`exit 0`, 0 CVE)
- **Vercel Static Artifact (`frontend/dist`):**
  - `node build_vercel.mjs`: **88 dashboard files + 91 auth files**, `41` file JS kiểm tra `node --check` **0 lỗi**, `index.html.backup_period_restructure = False`.
- **Linux Deploy Scripts & V5 Isolated Docker Runner (WSL2 Ubuntu 24.04.4 LTS):**
  - `bash -n` PASS (`exit 0`) trên `check_host_resources.sh`, `bootstrap_tenten_vps.sh`, `run_v5_docker_gates.sh`.
  - `bootstrap_tenten_vps.sh` DRY-RUN PASS trên Ubuntu 24.04.4 LTS.
  - `run_v5_docker_gates.sh` chạy thực tế và báo đúng trạng thái **`BLOCKED`** (`exit 3`: `Docker daemon is not running or unreachable`), ghi log thật tại `docs/evidence/v5/docker_gates/`.

---

## 4. Ma trận Release Gates R01–R20 (Trung thực, không gộp PARTIAL thành PASS)
| Gate | Trạng thái | Tóm tắt bằng chứng |
| :--- | :--- | :--- |
| `R01` | `PASS_EXECUTED` | Worktree bảo toàn; Full manifest 353 files + `manifest_sha256` đóng băng (`docs/evidence/v5/manifest.json`) |
| `R02` | `PASS_EXECUTED` | Đã audit delta 16 commit, `auth/router.py`, frontend auth/CV/employer, `sync_*survey.py` |
| `R03` | `PASS_EXECUTED` | Mọi lỗi tái hiện P1/P2 đã sửa kèm regression test (`test_v5_remediation_gates.py`) |
| `R04` | `PARTIAL` | Offline auth/RBAC/CSRF/JWT PASS; live HTTPS Caddy runtime `BLOCKED` do Docker daemon dừng |
| `R05` | `PASS_EXECUTED` | Clean `.venv_v3` 0-ignore: **352/352 passed x2** (`pytest_v5_run1.xml`, `pytest_v5_run2.xml`) |
| `R06` | `BLOCKED` | Full Playwright E2E trên production Docker stack chờ Docker daemon |
| `R07` | `PASS_EXECUTED` | CV PII redaction + backend `allow_external_llm` guard + grounded analytics đã kiểm chứng |
| `R08` | `BLOCKED` | Isolated Docker MySQL 8 fresh/upgrade/2x migration chờ Docker daemon (`run_v5_docker_gates.sh` sẵn sàng) |
| `R09` | `PARTIAL` | Preflight + 2GB Compose (`--profile workers`) PASS; Docker image build & non-root UID chờ Docker daemon |
| `R10` | `BLOCKED` | Live Caddy gateway + private ports + `/health/ready` container chờ Docker daemon |
| `R11` | `PARTIAL` | Vercel static artifact PASS (`88+91` files, 41 JS OK); Vercel preview chờ chủ dự án |
| `R12` | `PARTIAL` | `bash -n` & dry-run Ubuntu 24.04 PASS; live container deploy chờ Docker daemon |
| `R13` | `BLOCKED` | Isolated MySQL backup/restore & rollback chờ Docker daemon (`run_v5_docker_gates.sh` sẵn sàng) |
| `R14` | `PENDING_OWNER_ACTION` | `.github/workflows/ci.yml` đã cập nhật; cần chủ dự án commit/mở PR để chạy GitHub Actions |
| `R15` | `PARTIAL` | Fresh V5 `pip-audit` 0 CVE PASS; Trivy image scan chờ Docker daemon |
| `R16` | `BLOCKED` | Cấu hình hard cap 2 GB RAM (`1,088 MiB` steady-state) đã hoàn tất; đo tải & `docker stats` chờ Docker daemon |
| `R17` | `PASS_EXECUTED` | Hoàn thiện `docs/TENTEN_VPS_2GB_DEPLOYMENT.md` và `docs/OWNER_GO_LIVE_CHECKLIST.md` |
| `R18` | `PENDING_OWNER_ACTION` | Chờ xác nhận Cloud VPS TENTEN thực (không phải SSD Shared Hosting) & phê duyệt deploy |
| `R19` | `PENDING_OWNER_ACTION` | Chờ tên miền thật, DNS authoritative và phê duyệt promote Vercel production |
| `R20` | `PASS_EXECUTED` | Gemini (`gemini-3.5-flash-lite`) & Groq (`qwen/qwen3.8-27b`) test live `HTTP 200`; mặc định optional trong `.env.production.example` |

---

## 5. Hành động tối thiểu còn lại của chủ dự án
1. **Mở khóa toàn bộ gate Docker/MySQL/2GB RAM tại máy này:** Mở **Docker Desktop** từ Start Menu, đợi engine sang *Running*, rồi chạy 1 lệnh:
   ```powershell
   wsl -- bash /mnt/d/Kynang/ai-skill-gap-system/scripts/deploy/run_v5_docker_gates.sh
   ```
2. **Hoặc chạy trên GitHub Actions (Linux runner thật):** Review `git diff`, commit lên nhánh release riêng và mở PR để `.github/workflows/ci.yml` chạy đầy đủ build + MySQL 8 + pytest + kiểm tra non-root.
3. **Trước khi Go-Live trên TENTEN:** Hoàn thiện checklist trong `docs/OWNER_GO_LIVE_CHECKLIST.md` và làm đúng trình tự `docs/TENTEN_VPS_2GB_DEPLOYMENT.md` (xác nhận là **Cloud VPS Linux**, không phải SSD Shared Hosting).

*(Đã bảo toàn tuyệt đối worktree: không commit/push/merge/PR/deploy công khai, không sửa `MathVisionKid`, `research/`, `allowed_skills.json`, không chạy `sudo`, không reset Docker/WSL.)*
