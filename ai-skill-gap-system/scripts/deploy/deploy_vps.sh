#!/usr/bin/env bash
# Controlled VPS Linux Deployment & Rollback Script (Section 6.9 & 7.4).
# Runs preflight -> optional backup -> pinned SHA build -> one-shot migration -> up -> health smoke.
set -Eeuo pipefail

ENV_FILE="${ENV_FILE:-/opt/kynang/.env.production}"
COMPOSE_FILE="ai-skill-gap-system/infra/production/compose.yml"
PROJECT_NAME="${PROJECT_NAME:-kynang-production}"
DRY_RUN="false"

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN="true" ;;
    *) echo "Unknown arg: $arg" >&2; exit 2 ;;
  esac
done

echo "[DEPLOY] Step 1/5: Preflight validation..."
python3 ai-skill-gap-system/scripts/deploy/preflight.py --env-file "$ENV_FILE"
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" config --quiet

if [[ "$DRY_RUN" == "true" ]]; then
  echo "[DEPLOY] Dry-run passed. No containers modified."
  exit 0
fi

echo "[DEPLOY] Step 2/5: Pre-deploy MySQL backup (if mysql-db is running)..."
if docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" ps --status running mysql-db | grep -q mysql-db; then
  ENV_FILE="$ENV_FILE" PROJECT_NAME="$PROJECT_NAME" bash ai-skill-gap-system/scripts/deploy/backup_mysql.sh
else
  echo "[DEPLOY] mysql-db not running yet; skipping pre-deploy backup."
fi

echo "[DEPLOY] Step 3/5: Building immutable production images..."
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" build

echo "[DEPLOY] Step 4/5: Starting MySQL and running one-shot migration..."
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d mysql-db
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" run --rm db-migrate

echo "[DEPLOY] Step 5/5: Starting application stack and verifying health..."
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --wait
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T core-api \
  python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health/ready', timeout=5).read().decode())"

echo "[DEPLOY] Stack is healthy and ready."
