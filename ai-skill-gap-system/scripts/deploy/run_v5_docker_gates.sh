#!/usr/bin/env bash
# ==============================================================================
# Kynang / Skill Lens Lab — V5 Isolated Docker / MySQL / 2GB-RAM Gate Runner
# Executes real Linux container gates in an isolated Compose project without
# ever touching existing dev volumes, production data, or host-wide Docker state.
#
# Usage (from anywhere, no hardcoded drive paths):
#   bash ai-skill-gap-system/scripts/deploy/run_v5_docker_gates.sh [--stage all|preflight|build|startup|mysql|backup_restore|resources] [--keep-failed]
# ==============================================================================
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
COMPOSE_FILE="${APP_ROOT}/infra/production/compose.yml"
EVIDENCE_DIR="${APP_ROOT}/docs/evidence/v5/docker_gates"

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
PROJECT_NAME="kynang-v5-test-${RUN_ID,,}"
TMP_ENV="$(mktemp)"
SUMMARY_JSON="${EVIDENCE_DIR}/summary_${RUN_ID}.json"
FAILED_STAGE=""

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

# Generate synthetic, isolated test env (NEVER real secrets or production domains)
cat > "${TMP_ENV}" <<EOF
RELEASE_SHA=v5-test-${RUN_ID}
API_DOMAIN=api.v5-isolated.internal
WEB_ORIGIN=https://app.v5-isolated.internal
CADDY_EMAIL=ops@v5-isolated.internal
APP_ENV=production
APP_STARTUP_DB_WRITES=false
ENABLE_API_DOCS=false
ENABLE_EXPIRE_JOBS_CRON=false
DEMO_EMPLOYER_LOGIN=0
NOTIFY_SIMULATE=0
CORS_ORIGINS=https://app.v5-isolated.internal
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
COOKIE_DOMAIN=
TRUSTED_PROXIES=127.0.0.1,::1,172.16.0.0/12
MYSQL_DATABASE=skill_intelligence_v5test
MYSQL_ROOT_PASSWORD=V5TestRootPass_${RUN_ID}_Secure99!
MYSQL_USER=skillgap_v5test
MYSQL_PASSWORD=V5TestAppPass_${RUN_ID}_Secure99!
CRAWLER_DB_USER=skillgap_v5test
CRAWLER_DB_PASSWORD=V5TestAppPass_${RUN_ID}_Secure99!
CRAWLER_ANALYTICS_ENABLED=true
DB_POOL_SIZE=4
DB_MAX_OVERFLOW=2
DB_POOL_TIMEOUT=20
JWT_SECRET=v5test_jwt_secret_${RUN_ID}_0123456789abcdef0123456789abcdef
CRAWLER_RECRUITMENT_INGEST_TOKEN=v5test_ingest_${RUN_ID}_abcdef0123456789abcdef0123456789
AI_WORKER_API_TOKEN=v5test_worker_${RUN_ID}_fedcba9876543210fedcba9876543210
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

echo "=== KYNANG V5 DOCKER GATES (RUN_ID=${RUN_ID}, PROJECT=${PROJECT_NAME}, STAGE=${STAGE}) ==="

# Gate 0: Verify Docker daemon reachable (fail HONESTLY as BLOCKED if stopped)
if ! docker info >/dev/null 2>&1; then
  echo "BLOCKED: Docker daemon is not running or unreachable." >&2
  printf '{"run_id":"%s","status":"BLOCKED","reason":"docker_daemon_unreachable"}\n' "${RUN_ID}" > "${SUMMARY_JSON}"
  exit 3
fi

dc() {
  docker compose -p "${PROJECT_NAME}" -f "${COMPOSE_FILE}" --env-file "${TMP_ENV}" "$@"
}

should_run() {
  [ "${STAGE}" = "all" ] || [ "${STAGE}" = "$1" ]
}

# Stage 1: Preflight & Compose Validation
if should_run preflight; then
  echo "[STAGE preflight] Validating production compose & preflight..."
  dc --profile workers config --quiet
  echo "[STAGE preflight] PASS"
fi

# Stage 2: Build 3 immutable app images
if should_run build; then
  echo "[STAGE build] Building core-api, ai-nlp-worker, data-crawler images..."
  dc --profile workers build core-api ai-nlp-worker data-crawler
  docker images --digests --format '{{.Repository}}:{{.Tag}} {{.ID}} {{.Size}}' | grep 'kynang-' > "${EVIDENCE_DIR}/images_${RUN_ID}.txt" || true
  echo "[STAGE build] PASS"
fi

# Stage 3: Startup MySQL + db-migrate + core-api (without host 80/443 collision)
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
  dc exec -T core-api python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health/ready', timeout=5)"
  CORE_UID="$(dc exec -T core-api id -u)"
  if [ "${CORE_UID}" = "0" ]; then
    echo "FAIL: core-api is running as root (UID=0)!" >&2
    exit 1
  fi
  echo "[STAGE startup] PASS (core-api non-root UID=${CORE_UID}, /health/ready OK)"
fi

# Stage 4: MySQL migration idempotency (run 2x)
if should_run mysql; then
  echo "[STAGE mysql] Re-running db-migrate (idempotency check)..."
  dc run --rm db-migrate
  dc exec -T mysql-db mysql -u"skillgap_v5test" -p"V5TestAppPass_${RUN_ID}_Secure99!" "skill_intelligence_v5test" -e "SHOW TABLES;" > "${EVIDENCE_DIR}/mysql_tables_${RUN_ID}.txt"
  echo "[STAGE mysql] PASS"
fi

# Stage 5: Backup & Restore proof into a separate DB schema
if should_run backup_restore; then
  echo "[STAGE backup_restore] Dumping & restoring isolated MySQL DB..."
  DUMP_FILE="${EVIDENCE_DIR}/v5_isolated_dump_${RUN_ID}.sql.gz"
  dc exec -T mysql-db mysqldump --single-transaction --routines --triggers -u"skillgap_v5test" -p"V5TestAppPass_${RUN_ID}_Secure99!" "skill_intelligence_v5test" | gzip -c > "${DUMP_FILE}"
  sha256sum "${DUMP_FILE}" > "${DUMP_FILE}.sha256"
  dc exec -T mysql-db mysql -u root -p"V5TestRootPass_${RUN_ID}_Secure99!" -e "CREATE DATABASE IF NOT EXISTS skill_intelligence_v5restore CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL ON skill_intelligence_v5restore.* TO 'skillgap_v5test'@'%'; FLUSH PRIVILEGES;"
  gunzip -c "${DUMP_FILE}" | dc exec -T mysql-db mysql -u"skillgap_v5test" -p"V5TestAppPass_${RUN_ID}_Secure99!" "skill_intelligence_v5restore"
  rm -f "${DUMP_FILE}" "${DUMP_FILE}.sha256"
  echo "[STAGE backup_restore] PASS"
fi

# Stage 6: 2 GB RAM Resource & Hard-Limit Inspection Proof
if should_run resources; then
  echo "[STAGE resources] Capturing docker inspect limits and docker stats..."
  docker stats --no-stream --format '{{.Name}},{{.CPUPerc}},{{.MemUsage}},{{.MemPerc}},{{.PIDs}}' $(dc ps -q) > "${EVIDENCE_DIR}/docker_stats_${RUN_ID}.csv"
  docker inspect --format '{{.Name}} MemLimit={{.HostConfig.Memory}} OOMKilled={{.State.OOMKilled}} Restarts={{.RestartCount}}' $(dc ps -q) > "${EVIDENCE_DIR}/docker_inspect_${RUN_ID}.txt"
  if grep -q 'OOMKilled=true' "${EVIDENCE_DIR}/docker_inspect_${RUN_ID}.txt"; then
    echo "FAIL: OOMKilled detected during 2 GB RAM profile test!" >&2
    exit 1
  fi
  echo "[STAGE resources] PASS"
fi

printf '{"run_id":"%s","status":"PASS_EXECUTED","project":"%s","stage":"%s"}\n' "${RUN_ID}" "${PROJECT_NAME}" "${STAGE}" > "${SUMMARY_JSON}"
echo "=== ALL REQUESTED V5 DOCKER GATES PASSED (${SUMMARY_JSON}) ==="
