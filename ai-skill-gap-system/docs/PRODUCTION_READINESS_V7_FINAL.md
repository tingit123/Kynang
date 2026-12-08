# PRODUCTION READINESS REPORT — KYNANG / SKILL LENS LAB (V7 FINAL)

**Ngày lập:** 08/12/2026 | **Phạm vi:** Source Integration + MySQL 8.4.4 LTS + CI Main + Vercel Frontend Live (`https://skillgap.sbs`) + Hostinger DNS *(VPS TENTEN 2 GB RAM hoãn sang giai đoạn sau)*

---

## 1. Kết luận tổng hợp V7
| Hạng mục | Trạng thái | Bằng chứng thực tế |
| :--- | :--- | :--- |
| **`MAIN_INTEGRATED_VERIFIED`** | **`YES (PASS)`** | `origin/main` & `origin/Loc` = **`e3b9bc9b16472fa581e7bb551174efc68f66dcb5`**; GitHub Actions CI **PASS xanh 100%** ([Run 48097523899](https://github.com/tingit123/Kynang/actions/runs/48097523899) với MySQL 8.4.4 LTS + 359 tests + 3 Docker images non-root + `Release Quality Gate`) |
| **`FRONTEND_ONLY_LIVE`** | **`YES (PASS)`** | **`https://skillgap.sbs`** (`HTTP 200`, TLS `cert_w9gvpLQbAHjj3KL0yk6ozGWd`), **`https://www.skillgap.sbs`** (`HTTP 200`, TLS `cert_S17AfDe95QDLZ52cLkEpRt62`), **`https://kynang-skill-lens-lab.vercel.app`** (`dpl_GLH8wyQv89q7tu3g4r22rt1JbKbp`, `FRONTEND_ONLY` fail-closed) |
| **`RUNTIME_QUALIFIED_2GB`** | **`PARTIAL (PROFILE_SIMULATED PASS)`** | Đã chạy thực tế Docker 29.4.1 (`core-api` `69.48 MiB / 448 MiB` + `mysql-db` `185.4 MiB / 576 MiB` = `254.88 MiB`, `OOMKilled=false`, `27==27` restore); whole-host 2 GiB VM soak & offsite backup còn mở |
| **`FULL_STACK_GO_LIVE_VERIFIED`** | **`DEFERRED_OWNER_SCOPE`** | Backend VPS TENTEN 2 GB RAM & `api.skillgap.sbs` chưa triển khai trong phiên này theo quyết định chủ dự án |

---

## 2. Kết quả từng luồng (4 nhóm sự thật tách bạch)
1. **Git / Source Integration (`M01–M12`):**
   - Toàn bộ nhánh đã kiểm kê tại `docs/evidence/v7/BRANCH_INTEGRATION_MATRIX.md`: `Loc` (MERGED FF), `Tin`/`Nhien`/`thien` (`ALREADY_INCLUDED`), `hoang` (`SUPERSEDED` — đã tích hợp vào `src/features/courses/`), `dependabot/*` (`DEFERRED_DEPENDABOT`).
   - Nâng cấp **MySQL `8.0.40` (EOL 04/2026) → MySQL `8.4.4` LTS** trong `infra/production/compose.yml` và `.github/workflows/ci.yml`.
2. **Local & Remote CI Tests:**
   - GitHub Actions CI trên `origin/main` **`e3b9bc9b`**: **PASS xanh 100%** ([Run 48097523899](https://github.com/tingit123/Kynang/actions/runs/48097523899)) — chạy trên Ubuntu Linux thật với MySQL `8.4.4` LTS (migrate 2x), build 3 Docker images non-root, JS syntax + Vercel build, và `Release Quality Gate` (`if: always()`).
   - Local `.venv_v3`: `356/356` V6 + `3/3` V7 (`test_v7_release_gates.py`) = **359 tests**, `pip-audit` **0 CVE**.
3. **Public Frontend Vercel + Hostinger DNS (`F01–F12`):**
   - `skillgap.sbs` (`A @ -> 216.198.79.1`) và `www.skillgap.sbs` (`CNAME www -> b86acc25de6e90d6.vercel-dns-017.com`) đã xác minh đồng bộ trên authoritative NS (`cosmos.dns-parking.com`), `1.1.1.1`, `vercel domains verify` (`configured-correctly`, `certificate: issued`) và `curl -sI` (`HTTP 200 OK`).
   - Chế độ `FRONTEND_ONLY` hoạt động trung thực: hiển thị banner chuẩn bị, chặn mọi call `/api/*` bằng `503` sạch (không giả dữ liệu, không thu thập email/mật khẩu/CV), `/api/*` và file backup trả `HTTP 404`, mặc định `noindex, nofollow`.
4. **Hạng mục VPS TENTEN 2 GB RAM (Hoãn sang giai đoạn sau):**
   - Khi sẵn sàng mở VPS TENTEN: xác nhận là **Cloud VPS Linux** (không phải SSD Shared Hosting) → chạy `check_host_resources.sh` → `bootstrap_tenten_vps.sh` → `/opt/kynang/.env.production` + `preflight.py` → trỏ `A api.skillgap.sbs -> <VPS_IPv4>` → `deploy_vps.sh` (MySQL 8.4.4 LTS) → `create_admin.py --password-stdin` → rebuild & promote Vercel với `PUBLIC_DEPLOY_MODE=FULL_STACK` & `PUBLIC_API_BASE=https://api.skillgap.sbs`.
