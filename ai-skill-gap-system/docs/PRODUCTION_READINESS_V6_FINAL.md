# PRODUCTION READINESS REPORT — KYNANG / SKILL LENS LAB (V6 FINAL)

**Ngày lập:** 08/12/2026 | **Phiên bản:** V6 — Whole-Host 2 GB Qualification, Release Recovery & TENTEN Cloud VPS + Vercel + Hostinger DNS

---

## 1. Kết luận 4 tầng (4-Tier Release Verdict)
| Tầng nghiệm thu | Trạng thái | Giải trình trung thực |
| :--- | :--- | :--- |
| **`CODE_VERIFIED`** | **`PASS`** | 356/356 backend tests x2 (0 ignore, 0 skip), fresh `pip-audit` 0 CVE, `route_security_matrix.json`, Vercel static build 88+91 files (41 JS 0 errors), CI aggregate `always()` gate |
| **`RUNTIME_QUALIFIED_2GB`** | **`PARTIAL (PROFILE_SIMULATED PASS)`** | Đã chạy **Docker 29.4.1 thật**: build 3 image (`591MB`/`231MB`/`222MB`), MySQL 8.0.40 (`27` bảng, migrate 2x, dump+restore `27==27`), `core-api` (`UID=10001`, `ReadonlyRootfs=true`, **`69.48 MiB / 448 MiB`**) + `mysql-db` (**`185.4 MiB / 576 MiB`**) = **`254.88 MiB`** steady-state, `OOMKilled=false`, `Restarts=0`, `/health/ready` `p50=10.73ms` / `p95=33.25ms`. Còn thiếu soak 60–120 phút trên **VM whole-host 2 GiB** thực (máy WSL2 hiện tại 7.4 GiB) |
| **`READY_FOR_OWNER_DEPLOY`** | **`HOLD`** | Còn chờ: chạy GitHub Actions remote CI (PR), quét Trivy image trong CI, Playwright multi-role E2E trên staging, và chọn đích offsite backup |
| **`GO_LIVE_VERIFIED`** | **`PENDING_OWNER_ACTION`** | Chưa deploy công khai; chờ chủ dự án xác nhận TENTEN Cloud VPS Linux thực, tên miền & phê duyệt Go-Live |

---

## 2. Candidate Provenance & Full Source Fingerprint (Frozen)
- **Branch / HEAD:** `Loc` @ `bb732b87ec528a01d409f4879fe42687cb612dde` (ahead 16 commits of `origin/main` `7bfbc33d371e303f11ff3a1c6691c266b76dc62b`)
- **Full Source Manifest (`docs/evidence/v6/manifest.json`):** `359` files
  - **`manifest_sha256`:** `d1020f4a88ea6dc3e1c31e9bb1785e9aaf5e744a930632293612a340e000c8b7`
  - **`tracked_diff_sha256`:** `f975642a59eaebf15d74ad5e6d865a2fe2e6885a74c271f2f37b29e46882acac`

---

## 3. Bằng chứng Docker Runtime thực tế (Run `20261208T005402Z-704`)
| Hạng mục kiểm chứng | Kết quả thực đo | Bằng chứng |
| :--- | :--- | :--- |
| Build 3 production images | `kynang-core-api` (`591MB`), `kynang-ai-nlp-worker` (`231MB`), `kynang-data-crawler` (`222MB`) | `docs/evidence/v6/docker_gates/images_20261208T005402Z-704.txt` |
| Security & Non-root Runtime | `core-api` `UID=10001`, `ReadonlyRootfs=true`, `/docs -> 404`, `/api/auth/demo/employer -> 404` | `api_probes_*.txt`, `docker_inspect_*.txt` |
| Private Network Exposure | `core-api: {"8000/tcp": null}`, `mysql-db: {"3306/tcp": null, "33060/tcp": null}` (0 cổng nội bộ mở ra host) | `ports_20261208T005402Z-704.txt` |
| MySQL 8.0.40 & Migration 2x | `27` bảng tạo mới, `GET_LOCK` chạy lại lần 2 idempotent, `utf8mb4`, `max_connections=25`, `performance_schema=OFF` | `mysql_verify_20261208T005402Z-704.txt` |
| Backup & Restore cô lập | `mysqldump --single-transaction \| gzip` + SHA256 -> restore DB sạch: **`27 == 27` bảng** | `backup_restore_20261208T005402Z-704.sha256` |
| Container Memory & Latency | `core-api`: **`69.48 MiB / 448 MiB`** (`15.51%`); `mysql-db`: **`185.4 MiB / 576 MiB`** (`32.19%`); `OOMKilled=false`; `Restarts=0`; `/health/ready` (`n=30`) `p50=10.73ms`, `p95=33.25ms`, `max=42.07ms` | `docker_stats_*.csv`, `latency_smoke_*.txt` |

---

## 4. Bảng 12 hạng mục V6-01..V6-12 & 20 Gate R01–R20
- **V6-01..V6-12:** Chi tiết đầy đủ trong `docs/evidence/v6/finding_register.json` (`10` hạng mục `FIXED_VERIFIED`, `2` hạng mục `PARTIAL`: `V6-10` offsite backup target & `V6-11` live Vercel/Hostinger DNS).
- **R01–R20 (`docs/evidence/v6/gate_matrix.json`):**
  - **`PASS_EXECUTED` (10 gates):** `R01`, `R02`, `R03`, `R05` (`356/356 x2`), `R07`, `R08` (MySQL 8.0.40 Docker thật), `R09` (build 3 image + UID=10001 + read-only), `R12` (scripts + `run_v6_docker_gates.sh` exit 0), `R17`, `R20`.
  - **`PARTIAL` (7 gates — tách rõ subgate):** `R04`, `R10`, `R11` (`local_artifact PASS` / `vercel_preview PENDING`), `R13` (`isolated_backup_restore PASS` + `rollback_state_machine PASS` / `offsite_backup_drill PENDING`), `R14` (`local_ci_equivalent PASS` / `remote_github_actions PENDING`), `R15` (`pip_audit 0 CVE PASS` / `trivy_image_scan PENDING`), `R16` (`profile_simulated_2gb_caps PASS` / `whole_host_2gb_vm_soak PENDING`).
  - **`PENDING_OWNER_ACTION` (3 gates):** `R06` (Playwright E2E trên CI/staging), `R18` (TENTEN Cloud VPS provisioning/deploy), `R19` (Vercel promote & Hostinger DNS/TLS).

---

## 5. Runbook rút gọn 3 nhánh cho chủ dự án (Section 28)

### Nhánh A — Chạy lại toàn bộ Docker V6 Gates tại máy Windows này
```powershell
& "C:\Program Files\Git\bin\bash.exe" "D:/Kynang/ai-skill-gap-system/scripts/deploy/run_v6_docker_gates.sh"
```
*(Thành công khi dòng cuối in `=== ALL V6 DOCKER GATES PASSED` và `summary_v6.json` có `"status":"PASS_EXECUTED"`.)*

### Nhánh B — Chạy GitHub Actions Linux CI (không lẫn nhánh `Tin`)
```bash
git status --short
git checkout -b release/v6-candidate
git add -A
git commit -m "chore(release): V6 security, 2GB VPS profile, admission guard & CI gates"
git push -u origin release/v6-candidate
# Mở Pull Request vào main để kích hoạt .github/workflows/ci.yml (chờ job Release Quality Gate xanh)
```

### Nhánh C — Triển khai TENTEN Cloud VPS 2 GB RAM + Vercel + Hostinger DNS
1. Điền [PRODUCTION_RELEASE_OWNER_INPUT.example.env](file:///D:/Kynang/ai-skill-gap-system/infra/production/PRODUCTION_RELEASE_OWNER_INPUT.example.env) (chỉ giữ trên máy nội bộ, không commit).
2. Trên VPS TENTEN Ubuntu 24.04 (xác nhận là **Cloud VPS Linux**, không phải SSD Shared Hosting):
   - Kiểm tra tài nguyên chỉ-đọc: `bash ai-skill-gap-system/scripts/deploy/check_host_resources.sh`
   - Dry-run bootstrap: `bash ai-skill-gap-system/scripts/deploy/bootstrap_tenten_vps.sh --with-swap`
   - Apply sau khi duyệt: `sudo bash ai-skill-gap-system/scripts/deploy/bootstrap_tenten_vps.sh --apply --with-swap`
   - Tạo `/opt/kynang/.env.production` (`chmod 600`) và chạy `python3 ai-skill-gap-system/scripts/deploy/preflight.py --env-file /opt/kynang/.env.production`
   - Trỏ DNS `A api.<domain> -> <VPS_IPv4>`, deploy `deploy_vps.sh`, tạo Admin bằng `create_admin.py --password-stdin`, sau đó deploy Vercel (`Root: ai-skill-gap-system/frontend`, `Build: node build_vercel.mjs`, `Output: dist`).
