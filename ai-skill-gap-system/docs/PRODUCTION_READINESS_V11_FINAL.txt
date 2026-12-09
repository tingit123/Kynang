# KYNANG / SKILL LENS LAB — PRODUCTION READINESS V11 FINAL REPORT
Ngày lập: 09/12/2026 | Source Candidate SHA: `8ccac5036b723dfead963eaa4f8820add66f22d1` (`main` & `Loc`)

## 1. Kết Luận Độc Lập (4 Nhóm Verdict)
| Nhóm Verdict | Trạng thái | Bằng chứng thực tế |
|---|---|---|
| **1. `CODE_AND_RELEASE_VERIFIED`** | **PASS_EXECUTED** | 374/374 backend tests PASS x2 (`pytest_junit_run1.xml`, `pytest_junit_run2.xml`), 0 JS syntax errors, toàn bộ 17 lỗi (`V8-01..V8-11`, V10 runtime, `F11-01..F11-05`) đã **CLOSED**, `verify_release_evidence.py` V2 (`--self-test` + `--strict-all-done --scope pc`) **PASS**. |
| **2. `PC_PUBLIC_FULL_STACK_VERIFIED`** | **PASS_EXECUTED** | **`https://skillgap.sbs`** đã lên production **`FULL_STACK`** (`dpl_4qCiZvz1pFLFSdRWW3yMFGGnDS2H`, `0` banner Preview, `0` `noindex`, mobile `390x844` không cắt nút, `/auth` 49/49 asset `200`). **`https://api.skillgap.sbs`** đã active trên Cloudflare (`*.skillgap.sbs` Universal SSL tới `2027-03-09`, `1.1.1.1` & `8.8.8.8` phân giải thành công): `/health/ready -> 200`, `/api/dashboard/reporting-datasets -> 200 (6.437B)`, `/api/dashboard/analytics -> 200 (444.391B)`, `/docs -> 404`. Cả 4 container Docker (`mysql-db` `8.4.13.1`, `core-api` non-root, `caddy-pc` `2.11.9`, `cloudflared` tunnel `kynang-pc-api`) chạy nền bền vững (`restart: unless-stopped`), `startAll.bat` trả `STARTALL_RC=0`. |
| **3. `VPS_2GB_PREPARED_AND_REHEARSED`** | **PARTIAL (`PROFILE_SIMULATED`)** | `compose.yml` 2 GB (`mysql:8.4.13.1`, `caddy:2.11.9-alpine`, `nlp`/`crawler` chạy `--once` có khóa chung `heavy_job_locks`) & `deploy_vps.sh` (`--dry-run` mặc định, `--no-build`, `release_manager.py`, `flock`) đã kiểm chứng; riêng `T40` (whole-host 2 GiB VM) giữ trung thực **`BLOCKED`** do máy dev chạy Docker Desktop 7.4 GiB (không có hypervisor VM 2 GiB riêng). |
| **4. `VPS_GO_LIVE` (TENTEN VPS thật)** | **DEFERRED_OWNER_SCOPE** | Chủ dự án hoãn giai đoạn sau; không SSH hay cấp phát VPS thật. |

## 2. Xử Lý Dứt Điểm Các Phát Hiện V11 (`F11-01..F11-05`)
- **`F11-01`**: `Start-All.ps1` & `Status-All.ps1` hỗ trợ rõ `PUBLIC_FULL_STACK` (mặc định) vs `LOCAL_ONLY`, trả mã lỗi khác `0` nếu tunnel thiếu/chết, API lỗi, frontend sai mode hoặc mutex bận; `startAll.bat` đã chạy thật đạt **`STARTALL_RC=0`**.
- **`F11-02`**: Bổ sung cờ `--once` (và `WORKER_RUN_MODE=once` mặc định trong compose) + khóa `HEAVY_JOB_LOCK_FILE` + SIGTERM cho cả `ai-nlp-worker/src/main.py` và `data-crawler/src/scheduler.py`.
- **`F11-03`**: `Watchdog-PcServer.ps1` dùng mutex chung, tôn trọng `desired_state=STOPPED`, khôi phục Docker có giới hạn và chỉ restart container unhealthy mà không đụng `mysql-db` đang khỏe.
- **`F11-04`**: Nâng cấp `verify_release_evidence.py` lên V2 (kiểm tra full 40-hex SHA, phát hiện trùng ID, chặn path traversal/symlink, kiểm tra semantic JUnit XML, chế độ `--verify-pack` và `--strict-all-done --scope pc`).
- **`F11-05`**: Bổ sung `verify_release_evidence.py --self-test` vào `.github/workflows/ci.yml`.
