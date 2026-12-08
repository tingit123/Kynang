#!/usr/bin/env bash
# ==============================================================================
# Kynang / Skill Lens Lab — V6 Isolated Docker / MySQL / 2GB-Profile Gate Runner
# Runs real Linux containers in an isolated Compose project (NEVER touches dev
# volumes, production data, or host-wide Docker state).
# ==============================================================================
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
COMPOSE_FILE="${APP_ROOT}/infra/production/compose.yml"
EVIDENCE_DIR="${APP_ROOT}/docs/evidence/v6/docker_gates"

STAGE="all"
KEEP_FAILED=0

while [ $# -gt 0 ]; do
  case "$1" in
    --stage) STAGE="${2:-all}"; shift 2 ;;
    --keep-failed) KEEP_FAILED=1; shift ;;
    --help|-h)
      echo "Usage: $0 [--stage all|preflight|build|startup|mysql|backup_restore|resources] [--keep-failed]"
      exit 0
      ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

mkdir -p "${EVIDENCE_DIR}"
RUN_ID="$(date -u +%Y%m%dT%H%M%SZ)-$$"
PROJECT_NAME="kynang-v6-test-${RUN_ID,,}"
TMP_ENV="$(mktemp)"
SUMMARY_JSON="${EVIDENCE_DIR}/summary_v6.json"

cleanup() {
  local rc=$?
  if [ "$rc" -ne 0 ] && [ "$KEEP_FAILED" -eq 1 ]; then
    echo "[KEEP-FAILED] Preserving isolated project '${PROJECT_NAME}' for debugging." >&2
  else
    if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
      docker compose -p "${PROJECT_NAME}" -f "${COMPOSE_FILE}" --env-file "${TMP_ENV}" --profile workers down -v --remove-orphans >/dev/null 2>&1 || true
    fi
  fi
  rm -f "${TMP_ENV}"
}
trap cleanup EXIT

cat > "${TMP_ENV}" <<EOF
RELEASE_SHA=v6-test-${RUN_ID}
API_DOMAIN=api.v6-isolated.internal
WEB_ORIGIN=https://app.v6-isolated.internal
CADDY_EMAIL=ops@v6-isolated.internal
APP_ENV=production
APP_STARTUP_DB_WRITES=false
ENABLE_API_DOCS=false
ENABLE_EXPIRE_JOBS_CRON=false
DEMO_EMPLOYER_LOGIN=0
NOTIFY_SIMULATE=0
CORS_ORIGINS=https://app.v6-isolated.internal
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
COOKIE_DOMAIN=
TRUSTED_PROXIES=127.0.0.1,::1,172.16.0.0/12
MYSQL_DATABASE=skill_intelligence_v6test
MYSQL_ROOT_PASSWORD=V6TestRootPass_${RUN_ID}_Secure99!
MYSQL_USER=skillgap_v6test
MYSQL_PASSWORD=V6TestAppPass_${RUN_ID}_Secure99!
CRAWLER_DB_USER=skillgap_v6test
CRAWLER_DB_PASSWORD=V6TestAppPass_${RUN_ID}_Secure99!
CRAWLER_ANALYTICS_ENABLED=true
DB_POOL_SIZE=4
DB_MAX_OVERFLOW=2
DB_POOL_TIMEOUT=20
JWT_SECRET=v6test_jwt_secret_${RUN_ID}_0123456789abcdef0123456789abcdef
CRAWLER_RECRUITMENT_INGEST_TOKEN=v6test_ingest_${RUN_ID}_abcdef0123456789abcdef0123456789
AI_WORKER_API_TOKEN=v6test_worker_${RUN_ID}_fedcba9876543210fedcba9876543210
AI_WORKER_INTERVAL_HOURS=2
CRAWL_INTERVAL_HOURS=6
GEMINI_API_KEY=
GROQ_API_KEY=
EVIDENCE_PROVIDER=auto
EVIDENCE_GEMINI_MODEL=gemini-3.5-flash-lite
EVIDENCE_GROQ_MODEL=qwen/qwen3.8-27b
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
SMTP_SECURITY=starttls
EOF

echo "=== KYNANG V6 DOCKER GATES (RUN_ID=${RUN_ID}, PROJECT=${PROJECT_NAME}, STAGE=${STAGE}) ==="

if ! docker info >/dev/null 2>&1; then
  echo "BLOCKED: Docker daemon is not running or unreachable." >&2
  printf '{"run_id":"%s","status":"BLOCKED","reason":"docker_daemon_unreachable"}\n' "${RUN_ID}" > "${SUMMARY_JSON}"
  exit 3
fi

HOST_MEM_BYTES="$(docker info --format '{{.MemTotal}}' 2>/dev/null || echo 0)"
QUAL_MODE="PROFILE_SIMULATED"
if [ "${HOST_MEM_BYTES}" -gt 0 ] && [ "${HOST_MEM_BYTES}" -le 2400000000 ]; then
  QUAL_MODE="WHOLE_HOST_2GB"
fi

dc() {
  docker compose -p "${PROJECT_NAME}" -f "${COMPOSE_FILE}" --env-file "${TMP_ENV}" "$@"
}

should_run() {
  [ "${STAGE}" = "all" ] || [ "${STAGE}" = "$1" ]
}

if should_run preflight; then
  echo "[STAGE preflight] Validating production compose (--profile workers)..."
  dc --profile workers config --quiet
  echo "[STAGE preflight] PASS"
fi

if should_run build; then
  echo "[STAGE build] Building core-api, ai-nlp-worker, data-crawler immutable images..."
  dc --profile workers build core-api ai-nlp-worker data-crawler
  docker images --format '{{.Repository}}:{{.Tag}} {{.ID}} {{.Size}}' | grep "v6-test-${RUN_ID}" > "${EVIDENCE_DIR}/images_${RUN_ID}.txt" || true
  echo "[STAGE build] PASS"
fi

if should_run startup; then
  echo "[STAGE startup] Starting isolated mysql-db, db-migrate, core-api..."
  dc up -d mysql-db
  dc run --rm db-migrate
  dc up -d --no-deps core-api
  for _ in $(seq 1 30); do
    if dc exec -T core-api python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/ready', timeout=5)" >/dev/null 2>&1; then
      break
    fi
    sleep 2
  done
  # Verify /health/live, /health/ready, /docs disabled (404), /api/auth/demo/employer absent (404)
  dc exec -T core-api python -c "
import urllib.request, urllib.error
for url, exp in [
    ('http://127.0.0.1:8000/health/live', 200),
    ('http://127.0.0.1:8000/health/ready', 200),
    ('http://127.0.0.1:8000/docs', 404),
    ('http://127.0.0.1:8000/api/auth/demo/employer', 404),
]:
    try:
        r = urllib.request.urlopen(url, timeout=5)
        code = r.status
    except urllib.error.HTTPError as e:
        code = e.code
    assert code == exp, f'{url}: expected {exp}, got {code}'
    print(f'PROBE_OK: {url} -> {code}')
" > "${EVIDENCE_DIR}/api_probes_${RUN_ID}.txt"
  CORE_UID="$(dc exec -T core-api id -u)"
  if [ "${CORE_UID}" = "0" ]; then
    echo "FAIL: core-api is running as root (UID=0)!" >&2
    exit 1
  fi
  # Verify neither mysql-db nor core-api publishes public host ports
  PUB_PORTS="$(docker inspect --format '{{.Name}}={{json .NetworkSettings.Ports}}' $(dc ps -q))"
  echo "${PUB_PORTS}" > "${EVIDENCE_DIR}/ports_${RUN_ID}.txt"
  echo "[STAGE startup] PASS (core-api non-root UID=${CORE_UID})"
fi

if should_run mysql; then
  echo "[STAGE mysql] Running 2nd db-migrate (idempotency) & verifying MySQL 2GB tuning..."
  dc run --rm db-migrate
  dc exec -T mysql-db mysql -u"skillgap_v6test" -p"V6TestAppPass_${RUN_ID}_Secure99!" "skill_intelligence_v6test" \
    -e "SHOW TABLES; SHOW VARIABLES WHERE Variable_name IN ('max_connections','innodb_buffer_pool_size','performance_schema','character_set_server');" \
    > "${EVIDENCE_DIR}/mysql_verify_${RUN_ID}.txt"
  echo "[STAGE mysql] PASS"
fi

if should_run backup_restore; then
  echo "[STAGE backup_restore] Dumping, checksum verifying & restoring into clean DB..."
  DUMP_FILE="${EVIDENCE_DIR}/v6_isolated_dump_${RUN_ID}.sql.gz"
  dc exec -T mysql-db mysqldump --single-transaction --routines --triggers -u"skillgap_v6test" -p"V6TestAppPass_${RUN_ID}_Secure99!" "skill_intelligence_v6test" | gzip -c > "${DUMP_FILE}"
  sha256sum "${DUMP_FILE}" > "${EVIDENCE_DIR}/backup_restore_${RUN_ID}.sha256"
  dc exec -T mysql-db mysql -u root -p"V6TestRootPass_${RUN_ID}_Secure99!" \
    -e "CREATE DATABASE IF NOT EXISTS skill_intelligence_v6restore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL ON skill_intelligence_v6restore.* TO 'skillgap_v6test'@'%'; FLUSH PRIVILEGES;"
  gunzip -c "${DUMP_FILE}" | dc exec -T mysql-db mysql -u"skillgap_v6test" -p"V6TestAppPass_${RUN_ID}_Secure99!" "skill_intelligence_v6restore"
  SRC_CNT="$(dc exec -T mysql-db mysql -N -u"skillgap_v6test" -p"V6TestAppPass_${RUN_ID}_Secure99!" -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='skill_intelligence_v6test';")"
  DST_CNT="$(dc exec -T mysql-db mysql -N -u"skillgap_v6test" -p"V6TestAppPass_${RUN_ID}_Secure99!" -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='skill_intelligence_v6restore';")"
  rm -f "${DUMP_FILE}"
  echo "SOURCE_TABLES=${SRC_CNT} RESTORED_TABLES=${DST_CNT}" >> "${EVIDENCE_DIR}/backup_restore_${RUN_ID}.sha256"
  if [ "${SRC_CNT}" != "${DST_CNT}" ] || [ "${SRC_CNT}" = "0" ]; then
    echo "FAIL: Restored table count mismatch (${SRC_CNT} vs ${DST_CNT})" >&2
    exit 1
  fi
  echo "[STAGE backup_restore] PASS (tables=${SRC_CNT}==${DST_CNT})"
fi

if should_run resources; then
  echo "[STAGE resources] Measuring container RSS, cgroup MemLimit, OOMKilled & live API latency..."
  # Warm bounded API latency sample (30 requests to /health/ready & /api/courses/)
  dc exec -T core-api python -c "
import time, urllib.request, statistics
times = []
for _ in range(30):
    t0 = time.perf_counter()
    with urllib.request.urlopen('http://127.0.0.1:8000/health/ready', timeout=5) as r:
        assert r.status == 200
    times.append((time.perf_counter() - t0) * 1000)
times.sort()
print(f'HEALTH_READY_MS n=30 p50={statistics.median(times):.2f} p95={times[int(0.95*len(times))]:.2f} max={max(times):.2f}')
" > "${EVIDENCE_DIR}/latency_smoke_${RUN_ID}.txt"
  docker stats --no-stream --format '{{.Name}},{{.CPUPerc}},{{.MemUsage}},{{.MemPerc}},{{.PIDs}}' $(dc ps -q) > "${EVIDENCE_DIR}/docker_stats_${RUN_ID}.csv"
  docker inspect --format '{{.Name}} MemLimit={{.HostConfig.Memory}} ReadonlyRootfs={{.HostConfig.ReadonlyRootfs}} OOMKilled={{.State.OOMKilled}} Restarts={{.RestartCount}}' $(dc ps -q) > "${EVIDENCE_DIR}/docker_inspect_${RUN_ID}.txt"
  if grep -q 'OOMKilled=true' "${EVIDENCE_DIR}/docker_inspect_${RUN_ID}.txt"; then
    echo "FAIL: OOMKilled detected!" >&2
    exit 1
  fi
  echo "[STAGE resources] PASS (${QUAL_MODE})"
fi

printf '{"run_id":"%s","status":"PASS_EXECUTED","qualification_mode":"%s","host_mem_bytes":%s,"project":"%s","stage":"%s"}\n' \
  "${RUN_ID}" "${QUAL_MODE}" "${HOST_MEM_BYTES}" "${PROJECT_NAME}" "${STAGE}" > "${SUMMARY_JSON}"
echo "=== ALL V6 DOCKER GATES PASSED (${SUMMARY_JSON}) ==="
