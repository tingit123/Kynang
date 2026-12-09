# Independent Acceptance Audit — Kynang / Skill Lens Lab (V12 + Live 24/7 Cloud VPS Cutover)

- **Audit Timestamp (UTC):** `2026-12-09T08:55:38Z`
- **Verified Source SHA (`Loc == origin/main`):** `1d412513327d72440420026d8dcadea3c2120f17`
- **Backend Immutable Image Build SHA:** `c95891d56ccc0c8dfb9c9397fbbce833de5a8bb4` (commits after `c95891d` touched only frontend JS, `infra/production/compose.yml`, and `scripts/pc/Backup-All.ps1`)
- **GitHub Actions CI on `1d41251`:** Run `48260355081` — `completed / success` (4/4 jobs green, including MySQL 8.4 `F12-01` test, 3-service `pip-audit`, and Evidence Verifier V3 `--self-test`)
- **Vercel Production Deployment:** `dpl_C6aYGV8T49oLXe6n75BQCL6SyTQV` (`https://skillgap.sbs`, `FULL_STACK`, zero Preview banner)
- **Live 24/7 Cloud VPS:** `150.95.109.183` (CentOS Stream 10, 2 vCPU, `MemTotal: 1,746,040 kB`, 2 GiB swap, 50 GB SSD, `cgroup2fs`, `firewalld` locked to `22/80/443`, SSH key-only)
- **Public HTTPS Endpoint:** `https://api.skillgap.sbs` -> `A 150.95.109.183` (DNS only), Let's Encrypt TLS (`YE2`, valid to `2027-03-09`), `HSTS`, `HTTP/3`, `/health/ready -> 200`, `/docs -> 404`, `/api/kpi -> 401`, `/api/jobs/paged -> total=3693`

## Independent Raw Artifact Verification
1. **Backend Unit & Integration Suite (2x Clean Runs):** `pytest_junit_run1.xml` and `pytest_junit_run2.xml` — exact 383 real `<testcase>` entries each, `0 failures`, `0 errors`, `0 skipped`, 100% identical testcase inventory across both runs.
2. **F12-01 Canonical 3NF + ORM Jobs Proof on Disposable MySQL 8.4.13.1:** `f12_01_mysql84_proof.json` — proves idempotent migration x2, collision-free `canonical_id = 1_000_000 + job_id`, exact count (`0 ORM + 25 3NF = 25`, `1 colliding ORM + 25 3NF = 26`), truthful `409 Conflict` on unowned 3NF apply, and `REPEATABLE READ`-safe parallel apply concurrency (`2/2 HTTP 201`, zero duplicate mirrors, zero `500`s).
3. **Multi-Service Vulnerability & Image Scans:** `pip_audit_core_api.json` (`0`), `pip_audit_nlp_worker.json` (`0`), `pip_audit_crawler.json` (`0`), `trivy_core_api_v12.json`, `trivy_caddy.json`, `trivy_cloudflared.json`.
4. **Live AI Provenance & Consent Enforcement:** `ai_provider_provenance_v12.json` — `allow_external_llm=false` stays local (`SkillGap Intelligent ESCO Engine`), `allow_external_llm=true` calls live `Google Gemini AI (gemini-3.5-flash-lite - Cloud API)` with `external_llm_used=true`.
5. **Real Whole-Host 2 GB Cloud VPS Qualification (`T40` & `T47`):** `t40_vps_2gb_real_qualification.json` and `vps_public_cutover_v12.json` — executed directly on `150.95.109.183` (`1,705 MiB` physical RAM):
   - Steady-state idle: `MemAvailable=692 MiB`, `caddy=14.13/128 MiB`, `core-api=92.68/448 MiB`, `mysql-db=497.7/576 MiB`.
   - Mixed API load pilot (`c=5` and `c=10`, 80 requests): `0.0%` error rate, `MemAvailable=558 MiB` post-load.
   - Cross-container heavy-job lock contention: idle `ai-nlp-worker` exited `0`; contended lock exited `75` (`EX_TEMPFAIL`).
   - Online backup (`backup_mysql.sh`) + SHA256 verify + disposable DB restore parity: `57 tables, 7 views, 3691 3NF jobs, 2 job_postings, 3 users`.
   - Stability: `0` kernel OOM events, `0` container restarts across all 3 services, daily automated backup cron installed at `/etc/cron.d/kynang-vps-ops`.
6. **Live Browser QA & 16-Viewport Responsive Proof:** `RESPONSIVE_MATRIX.csv` (16 viewports + mobile `/auth`, `0 px` overflow) and `playwright_e2e_v12.json` (live `#/jobs` 24-card pagination + load-more to 48 cards, Worker register/reload/Gemini AI CV `200`/logout, Employer portal zero overlap, `remaining_qa_users = 0` in VPS MySQL).

## Final Independent Verdicts
- `CODE_AND_RELEASE_VERIFIED`: **PASS_EXECUTED**
- `PC_PUBLIC_FULL_STACK_VERIFIED`: **PASS_EXECUTED** (rollback tunnel & local one-click `startAll.bat` preserved)
- `VPS_2GB_PREPARED_AND_REHEARSED`: **PASS_EXECUTED**
- `VPS_PRODUCTION_24_7_LIVE`: **PASS_EXECUTED** (`https://skillgap.sbs` + `https://api.skillgap.sbs` live 24/7 on `150.95.109.183`)
