#!/usr/bin/env bash
# Gate B5 — One-command isolated Docker/MySQL 8/Non-Root/Backup-Restore verification harness.
# Uses a unique Compose project name (`kynang-v4-test-<runid>`) so it NEVER touches
# any existing `ai-skill-gap-system` containers or `mysql_data` volumes.
set -Eeuo pipefail

RUN_ID="${RUN_ID:-$(date -u +%Y%m%d%H%M%S)}"
PROJECT_NAME="kynang-v4-test-${RUN_ID}"
REPO_ROOT="$(git rev-parse --show-toplevel)"
APP_DIR="${REPO_ROOT}/ai-skill-gap-system"
EVIDENCE_DIR="${APP_DIR}/docs/evidence/v4"
TMP_ENV="$(mktemp /tmp/kynang_v4_test_XXXXXX.env)"
BACKUP_DIR="/tmp/kynang_v4_backups_${RUN_ID}"

cleanup() {
  local rc=$?
  echo "[HARNESS] Cleaning up isolated project=${PROJECT_NAME} (exit=${rc})..."
  docker compose -p "$PROJECT_NAME" -f "${APP_DIR}/infra/production/compose.yml" --env-file "$TMP_ENV" down -v --remove-orphans >/dev/null 2>&1 || true
  rm -f "$TMP_ENV"
  rm -rf "$BACKUP_DIR"
  exit "$rc"
}
trap cleanup EXIT

mkdir -p "$EVIDENCE_DIR" "$BACKUP_DIR"

echo "[HARNESS] Step 1: Verify Docker Linux daemon..."
docker info --format 'SERVER={{.ServerVersion}} OS={{.OSType}} ARCH={{.Architecture}}' | tee "${EVIDENCE_DIR}/docker_info.txt"

cat <<EOF > "$TMP_ENV"
RELEASE_SHA=$(git -C "$REPO_ROOT" rev-parse HEAD)
API_DOMAIN=api.kynang-local-test.org
WEB_ORIGIN=https://kynang-local-test.org
CADDY_EMAIL=ops@kynang-local-test.org
APP_ENV=production
APP_STARTUP_DB_WRITES=false
COOKIE_SECURE=true
DEMO_EMPLOYER_LOGIN=0
NOTIFY_SIMULATE=0
CORS_ORIGINS=https://kynang-local-test.org
MYSQL_DATABASE=skill_intelligence_v4test
MYSQL_ROOT_PASSWORD=$(openssl rand -hex 16)
MYSQL_USER=skillgap_v4app
MYSQL_PASSWORD=$(openssl rand -hex 16)
JWT_SECRET=$(openssl rand -hex 32)
CRAWLER_RECRUITMENT_INGEST_TOKEN=$(openssl rand -hex 24)
AI_WORKER_API_TOKEN=$(openssl rand -hex 24)
EOF
chmod 600 "$TMP_ENV"

echo "[HARNESS] Step 2: Preflight & Compose config validation..."
python3 "${APP_DIR}/scripts/deploy/preflight.py" --env-file "$TMP_ENV"
docker compose -p "$PROJECT_NAME" -f "${APP_DIR}/infra/production/compose.yml" --env-file "$TMP_ENV" config --quiet

echo "[HARNESS] Step 3: Build production images & verify non-root UID != 0..."
docker build -f "${APP_DIR}/backend/core-api-backend/Dockerfile.prod" -t "kynang-core-api:${RUN_ID}" "${APP_DIR}/backend/core-api-backend"
docker build -f "${APP_DIR}/backend/ai-nlp-worker/Dockerfile" -t "kynang-ai-worker:${RUN_ID}" "${APP_DIR}/backend/ai-nlp-worker"
docker build -f "${APP_DIR}/backend/data-crawler/Dockerfile" -t "kynang-crawler:${RUN_ID}" "${APP_DIR}/backend/data-crawler"
test "$(docker run --rm --entrypoint id "kynang-core-api:${RUN_ID}" -u)" != "0"
test "$(docker run --rm --entrypoint id "kynang-ai-worker:${RUN_ID}" -u)" != "0"
test "$(docker run --rm --entrypoint id "kynang-crawler:${RUN_ID}" -u)" != "0"

echo "[HARNESS] Step 4: Start isolated MySQL 8 & run 2x idempotent migration + concurrent GET_LOCK..."
docker compose -p "$PROJECT_NAME" -f "${APP_DIR}/infra/production/compose.yml" --env-file "$TMP_ENV" up -d mysql-db
docker compose -p "$PROJECT_NAME" -f "${APP_DIR}/infra/production/compose.yml" --env-file "$TMP_ENV" run --rm db-migrate
docker compose -p "$PROJECT_NAME" -f "${APP_DIR}/infra/production/compose.yml" --env-file "$TMP_ENV" run --rm db-migrate

echo "[HARNESS] Step 5: Real MySQL consistent backup & restore drill..."
ENV_FILE="$TMP_ENV" PROJECT_NAME="$PROJECT_NAME" BACKUP_DIR="$BACKUP_DIR" \
  bash "${APP_DIR}/scripts/deploy/backup_mysql.sh"
LATEST_ARCHIVE="$(ls -t "${BACKUP_DIR}"/kynang_*.sql.gz | head -n 1)"
bash "${APP_DIR}/scripts/deploy/restore_mysql.sh" \
  --archive "$LATEST_ARCHIVE" \
  --target-project "$PROJECT_NAME" \
  --env-file "$TMP_ENV" \
  --compose-file "${APP_DIR}/infra/production/compose.yml" \
  --confirm-restore

echo "[HARNESS] ALL ISOLATED DOCKER/MYSQL/BACKUP-RESTORE GATES PASSED!"
