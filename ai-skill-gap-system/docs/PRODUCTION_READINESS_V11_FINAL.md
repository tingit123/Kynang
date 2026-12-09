# BÁO CÁO NGHIỆM THU V11 (DEEP PASS) — KYNANG / SKILL LENS LAB
**Ngày niêm phong:** 09/12/2026 (UTC)  
**Source Candidate SHA (Code + Tests + Config):** `e0087fa00789885420ce9ab8512b5807cf37b3a2` (`Loc` == `origin/main`)  
**PC Backend Immutable Image:** `kynang-core-api:06325d403a33ae43dc729fdc2384e04302554621` (`sha256:9533a16758a343885ff15cc4a5d55dfa7293c99e767d7db725266e9b8708ec01`, không đổi backend sau `06325d4`)  
**Vercel Production Deployment:** `dpl_9MTbwmcD4bBaBig2Ku53YkEecJMx` (`FULL_STACK`, `release_sha=e0087fa`)  
**GitHub Actions CI (trên đúng `e0087fa`):** Run `48239499353` — **4/4 Jobs `success`**

---

## 1. Bốn Kết Luận Độc Lập (Honest Verdicts — Không Ngụy Tạo PASS)
| Kết luận | Trạng thái | Căn cứ xác minh thực tế |
|---|---|---|
| **1. `CODE_AND_RELEASE_VERIFIED`** | **PASS_EXECUTED** | `pytest` sạch **379 passed x 2 lượt** (0 failed, 0 skipped, 0 errors; +23/23 targeted sau sửa 1 dòng `index.html`), `pip-audit` **0 lỗ hổng**, 118 OpenAPI routes, GitHub Actions CI `48239499353` xanh **4/4**, **23/23** lỗi trong `BUG_REGISTER.json` đã đóng. |
| **2. `PC_PUBLIC_FULL_STACK_VERIFIED`** | **PASS_EXECUTED** | `https://skillgap.sbs` chạy live chế độ **`FULL_STACK`** (0 banner Preview, 0 `noindex`), `https://www.skillgap.sbs/` chuyển hướng **`308 Permanent Redirect -> https://skillgap.sbs/`**, `https://api.skillgap.sbs/health/ready` trả `200 OK` qua 4 container Docker (`mysql:8.4.13.1`, `core-api` UID 10001, `caddy:2.11.9-alpine`, `cloudflared` named tunnel `kynang-pc-api`). Toàn bộ kiểm thử Chrome thực tế (7 viewport, `/auth`, Register/Login/F5/Logout, `#/jobs` 250 việc làm thật, `#/cv-upload` 200 OK) đạt 100%; `Update-All.ps1 -Apply` & `Status-All.ps1 -Strict` đạt exit 0. |
| **3. `VPS_2GB_PREPARED_AND_REHEARSED`** | **PARTIAL (`T40` BLOCKED)** | Cấu hình `compose.yml` 2GB, `deploy_vps.sh` immutable pull-only, `release_manager.py`, và khóa chia sẻ liên container (UID `10001` ↔ `10002`, idle `exit 0`, contention `exit 75`) đã kiểm chứng thực tế. Tuy nhiên `T40` (ngâm tải 9 chế độ trên VM 2 GiB toàn host) giữ nguyên trạng thái trung thực **`BLOCKED`** do máy dev chạy Docker Desktop 7.4 GiB và không có hypervisor VM 2 GiB chuyên dụng. |
| **4. `VPS_GO_LIVE`** | **DEFERRED_OWNER_SCOPE** | Chủ dự án chủ động hoãn triển khai SSH lên VPS TENTEN thật; không thao tác/SSH vào VPS ngoài phạm vi. |

---

## 2. Kết Quả Kiểm Chứng Thực Tế Vòng Deep Pass (6 Lỗi Phát Hiện & Đã Đóng Hoàn Toàn)
1. **`V11-BUG-18` (P0 — Cross-UID Shared Lock dưới Linux `fs.protected_regular=2`):**  
   - **Nguyên nhân:** `core-api` (UID `10001`) tạo `/var/run/kynang-locks/heavy.lock` trong thư mục sticky khiến `ai-nlp-worker` (UID `10002`) bị `PermissionError` khi mở `O_CREAT`.  
   - **Khắc phục:** Thống nhất group `appgroup` GID `10001` cho cả 3 Dockerfile (`core-api`, `ai-nlp-worker`, `data-crawler`), `chmod 2775 /var/run/kynang-locks`, quyền file `0664`, mở `"r+"` trước `"a+"`.  
   - **Bằng chứng thực thi (`cross_container_lock_proof.txt`):** `core-api` acquire lock → `ai-nlp-worker --once` chạy sạch khi nhàn rỗi (`exit 0`) → khi `core-api` đang giữ lock, worker thoát sạch có kiểm soát (`exit 75`).
2. **`V11-BUG-19` (P1 — Trang `#/jobs` hiện `"0 việc làm"` trên DB 3NF sạch):**  
   - **Nguyên nhân:** Bảng ORM `job_postings` có 0 dòng khi khởi tạo mới từ `01_skill_intelligence.sql.gz`, trong khi bảng 3NF `jobs` có sẵn **3.691 việc làm** thật.  
   - **Khắc phục:** Bổ sung fallback truy vấn tham số hóa bảng 3NF `jobs` (`JOIN companies, positions, industries, job_locations, provinces, job_skills, skills`) trong `src/modules/jobs/router.py` (`list_jobs`, `list_jobs_paged`, `get_job`, `_ensure_job_posting_from_3nf`).  
   - **Bằng chứng thực thi:** `https://api.skillgap.sbs/api/jobs/paged` trả `total=3691`; Chrome trên `https://skillgap.sbs/#/jobs` hiển thị **250 việc làm** thật (`GET /api/jobs/?limit=1000 -> 200`).
3. **`V11-BUG-20` (P1 — Mobile Header đè `<h1>` trên `320–375px` & cắt tab `Tổng quan` ở `1024px`):**  
   - **Nguyên nhân:** `responsive.css` nạp trước `public-layout.css` (nơi `body.candidate-purple-theme #publicNavbar` đặt `position: fixed !important`), gây đè `+26.93px`.  
   - **Khắc phục:** Chuyển `responsive.css?v=20261209-v11` xuống cuối cùng trong `index.html`, tăng specificity `body.candidate-purple-theme #publicNavbar { position: sticky !important }`, và mở rộng `justify-content: flex-start` cho `<= 1180px`.  
   - **Bằng chứng đo Chrome trực tiếp trên `e0087fa`:** `320x568`, `360x800`, `375x812` đều `overflow=false`, `nav.bottom=186.93` vs `h1.top=350.93` (**dư `+164px`, 0 đè chữ**); `390x844`, `768x1024`, `1024x768`, `1366x768` đều `0` tràn ngang và `Tổng quan` hiển thị đủ (`left >= 28px`).
4. **`V11-BUG-21` (P1 — `/auth?view=register` vỡ ngang & `#status` bóp form trên `320px`):**  
   - **Khắc phục:** Đặt `.form-panel { display: flex !important; flex-direction: column !important }` và `@media (max-width: 380px)` trong `auth-web/auth.css`.  
   - **Bằng chứng Chrome:** `320x568` (`htmlW=304.67 <= 320`) và `390x844` (`htmlW=374.67 <= 390`), `#status` xếp dọc sạch bên dưới nút submit, không bóp ô nhập liệu.
5. **`V11-BUG-22` (P1 — `www.skillgap.sbs/` trả `200` thay vì chuyển hướng chuẩn hóa):**  
   - **Khắc phục:** Thêm rule redirect trong `frontend/vercel.json` và cấu hình Vercel Edge domain redirect `www.skillgap.sbs -> skillgap.sbs (308)`.  
   - **Bằng chứng:** `curl -sI https://www.skillgap.sbs/` trả `HTTP/1.1 308 Permanent Redirect`, `Location: https://skillgap.sbs/`.
6. **`V11-BUG-23` (P2 — `#candProfileBadge` hiện cứng `"Nguyễn Văn An"` khi đã đăng nhập):**  
   - **Khắc phục:** Đồng bộ `getCandidateProfileSummary()` trong `router.js` và `auth-and-guards.js` theo `currentUser.full_name`.  
   - **Bằng chứng Chrome:** Sau khi đăng ký/đăng nhập user tổng hợp `QA V11 Badge User`, `#candProfileBadge` trên `#/jobs` hiển thị chính xác **`"QA V11 Badge User (6 kỹ năng)"`** (sau đó đã đăng xuất và xóa user QA khỏi MySQL, `remaining_qa_users = 0`).

---

## 3. Kho Bằng Chứng Niêm Phong (`ai-skill-gap-system/docs/evidence/v11/`)
- `gate_catalog.json` & `gate_results.json`: 48/48 gate (`46 PASS_EXECUTED`, `1 BLOCKED [T40]`, `1 DEFERRED_OWNER_SCOPE [T47]`)
- `BUG_REGISTER.json`: 23/23 lỗi đã đóng (`0 open_in_scope`)
- `pytest_junit_run1.xml` & `pytest_junit_run2.xml`: 379 passed x 2 lượt sạch
- `pip_audit_v11.json`: 0 lỗ hổng bảo mật Python
- `backend_routes_inventory.json`: 118 tuyến OpenAPI chuẩn UTF-8
- `cross_container_lock_proof.txt`: Bằng chứng thực tế shared lock liên container (`exit 0` / `exit 75`)
- `checkpoint.json`, `OWNER_HANDOFF.txt`, và `SHA256SUMS.txt` đã được xác thực chặt bởi `verify_release_evidence.py --strict-all-done --scope pc --expected-source-sha e0087fa00789885420ce9ab8512b5807cf37b3a2`.
