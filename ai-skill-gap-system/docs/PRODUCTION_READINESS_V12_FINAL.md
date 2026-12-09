# PRODUCTION READINESS FINAL REPORT — V12 + REAL 24/7 CLOUD VPS CUTOVER
**Dự án:** Kynang / Skill Lens Lab (`https://github.com/tingit123/Kynang.git`)  
**Ngày niêm phong:** 09/12/2026 (UTC)  
**Source Candidate SHA (`Loc == origin/main`):** `1d412513327d72440420026d8dcadea3c2120f17`  
**GitHub Actions CI Run:** `48260355081` (`completed / success` — 4/4 jobs green)  
**Vercel Frontend Production:** `https://skillgap.sbs` (`dpl_C6aYGV8T49oLXe6n75BQCL6SyTQV`, `FULL_STACK`, 0 preview banner)  
**Cloud VPS 24/7 Backend:** `https://api.skillgap.sbs` → `A 150.95.109.183` (DNS only, Let's Encrypt TLS `YE2`, Caddy `2.11.9-alpine`, MySQL `8.4.13.1`, CentOS Stream 10, 2 vCPU / 2 GB RAM)

---

## 1. Kết luận nghiệm thu độc lập (4/4 Verdicts `PASS_EXECUTED`)

| Hạng mục | Trạng thái | Bằng chứng gốc (`docs/evidence/v12/`) |
|---|---|---|
| `CODE_AND_RELEASE_VERIFIED` | **PASS_EXECUTED** | `pytest_junit_run1.xml`, `pytest_junit_run2.xml` (383/383 x2), `f12_01_mysql84_proof.json`, `pip_audit_*.json` (0 vulns x3), `trivy_*.json` |
| `PC_PUBLIC_FULL_STACK_VERIFIED` | **PASS_EXECUTED** | `local_public_parity_v12.json`, `Backup-All.ps1` pure UTF-8 verified, rollback Cloudflare Tunnel `kynang-pc-api` preserved |
| `VPS_2GB_PREPARED_AND_REHEARSED` | **PASS_EXECUTED** | `t40_vps_2gb_real_qualification.json` (real whole-host 2GB VPS `150.95.109.183`: load `c=5/10` 0% error, lock `exit 75`, online backup+restore `57/7/3691`, 0 OOM, 0 restarts) |
| `VPS_PRODUCTION_24_7_LIVE` | **PASS_EXECUTED** | `vps_public_cutover_v12.json`, `playwright_e2e_v12.json`, `RESPONSIVE_MATRIX.csv` (16 viewports + mobile `/auth`, 0 overflow) |

**Ma trận cổng kiểm định:** **48 / 48 gates `PASS_EXECUTED`** (`verify_release_evidence.py --strict-all-done --scope all --expected-source-sha 1d412513327d72440420026d8dcadea3c2120f17` → **EXIT 0**).

---

## 2. Những lỗi trọng yếu đã giải quyết dứt điểm trong V12

1. **`F12-01` (P0) — Canonical 3NF + ORM `job_postings` Engine & Data Honesty (`c95891d`)**
   - Thêm cột unique `source_3nf_job_id` + migration idempotent `20261209_v12_jobs_canonical_identity`.
   - Truy vấn thống nhất bằng SQL `UNION ALL` + `NOT EXISTS` khử trùng và gán `canonical_id = 1_000_000 + job_id` không đụng khóa chính ORM; đếm `total` và phân trang trực tiếp trong SQL.
   - Bỏ toàn bộ giá trị mặc định bịa đặt `"Cần Thơ"` / `"Công nghệ Thông tin"`; hiển thị `"Chưa xác định"` và nhãn `"📊 Tin tham khảo thị trường"` cho tin crawl 3NF không có nhà tuyển dụng (`HTTP 409` nếu cố gọi apply).
   - Xử lý race condition `REPEATABLE READ` trên MySQL 8.4 bằng `db.rollback()` + truy vấn lại bản ghi thắng cuộc khi 2 luồng nộp đồng thời (`2/2 HTTP 201`, không nhân bản, không `500`).
2. **Đồng bộ đa tab & xóa sạch đọc JWT `localStorage` (`8a278ac`)**
   - Đồng bộ trạng thái đăng nhập giữa các tab (`storage`, `visibilitychange`, `focus`) và chỉ dùng cookie `HttpOnly Secure` (`credentials: 'include'`) trên toàn bộ 9 module frontend.
3. **Vá UI thực tế trên `#/jobs` & banner chờ duyệt (`4b5bcba`)**
   - Phân trang tăng dần 24 thẻ/lần + nút `"Xem thêm việc làm"` triệt tiêu đứng trình duyệt trên `#/jobs`.
   - Đưa banner chờ duyệt vào luồng nội dung dưới thanh điều hướng để không che nút navbar.
4. **Sửa lỗi xuất UTF-16LE trên Windows `Backup-All.ps1` & tinh chỉnh RAM Caddy trên VPS 2GB (`1d41251`)**
   - `Backup-All.ps1` dump trực tiếp trong container `--default-character-set=utf8mb4` + `docker cp` (tương thích 100% restore Linux).
   - Tăng giới hạn RAM `caddy` từ `64m` → `128m` (thực tế idle `14.13 MiB / 128 MiB`, tổng trống `692 MiB` RAM vật lý trên VPS 2GB).
5. **Nâng cấp Evidence Verifier lên V3 (`F12-07`, `c95891d`)**
   - Phân tích từng thẻ `<testcase>` thật trong JUnit XML, khóa danh mục 48 cổng bất biến, chống tự chứng nhận `T23`/`T48`, kiểm đủ >=16 viewport responsive và quét rò rỉ bí mật.

---

## 3. Hạ tầng VPS 24/7 đang chạy thật (`150.95.109.183`)

- **Hệ điều hành & Bảo mật:** CentOS Stream 10 (`6.12.0-122.el10.x86_64`), SSH chỉ nhận khóa `ed25519` (`PasswordAuthentication no`), `firewalld` chỉ mở `22/tcp`, `80/tcp`, `443/tcp`, `443/udp`, `vm.swappiness=10`.
- **Docker Immutable Stack (`/opt/kynang/infra/production`):**
  - `mysql-db` (`mysql:8.4.13.1`): `497.7 / 576 MiB`, **57 bảng + 7 views + 3.691 tin 3NF + 2 tin trực tiếp + 3 tài khoản thật + 6.397 kỹ năng** (`remaining_qa_users = 0`).
  - `core-api` (`kynang-core-api:c95891d...`): `92.68 / 448 MiB`, non-root, read-only rootfs.
  - `caddy` (`caddy:2.11.9-alpine`): `14.13 / 128 MiB`, tự động cấp & gia hạn chứng chỉ Let's Encrypt cho `api.skillgap.sbs` (hạn `09/03/2027`), `HSTS`, `HTTP/3`, ẩn header `Server`.
- **Sao lưu tự động hằng ngày:** `/etc/cron.d/kynang-vps-ops` chạy `backup_mysql.sh` lúc `03:15 UTC` (`10:15 VN`) hằng ngày, lưu `/var/backups/kynang` kèm `.sha256`, giữ 14 ngày.
- **Dự phòng rollback:** Tunnel PC `kynang-pc-api` trên Cloudflare Zero Trust và dữ liệu MySQL PC được giữ nguyên vẹn — có thể tắt máy PC bình thường vì hệ thống đã chạy 24/7 trên VPS.
