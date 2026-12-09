#!/usr/bin/env bash
# Controlled VPS Linux Deployment Script (V8-01 / V8-02 / V10).
# Defaults to DRY-RUN (plan-only). Requires explicit --apply to mutate containers.
# NEVER runs `docker compose build` on a 2 GB VPS; pulls immutable digest/tagged images
# or imports an offline verified image archive (--offline-archive <tar> --archive-sha256 <sha>).
# Integrates release_manager.py atomic state journal and flock deployment locking.
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
REPO_ROOT="$(cd "$APP_ROOT/.." && pwd)"

ENV_FILE="${ENV_FILE:-/opt/kynang/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-$APP_ROOT/infra/production/compose.yml}"
PROJECT_NAME="${PROJECT_NAME:-kynang-production}"
STATE_DIR="${STATE_DIR:-/opt/kynang/state}"
RELEASE_ID="${RELEASE_ID:-${RELEASE_SHA:-}}"
IMAGE_DIGEST="${IMAGE_DIGEST:-}"
OFFLINE_ARCHIVE=""
ARCHIVE_SHA256=""
APPLY="false"

usage() {
  cat <<'EOF'
Usage: deploy_vps.sh [--dry-run | --apply] [--target <project>] [--env-file <path>]
                     [--state-dir <dir>] [--release-id <sha>] [--image-digest <sha256:...>]
                     [--offline-archive <tar> --archive-sha256 <hex>]
Defaults to --dry-run (safe plan-only). Explicit --apply is required to deploy.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) APPLY="false"; shift ;;
    --apply) APPLY="true"; shift ;;
    --target) PROJECT_NAME="$2"; shift 2 ;;
    --env-file) ENV_FILE="$2"; shift 2 ;;
    --state-dir) STATE_DIR="$2"; shift 2 ;;
    --release-id) RELEASE_ID="$2"; shift 2 ;;
    --image-digest) IMAGE_DIGEST="$2"; shift 2 ;;
    --offline-archive) OFFLINE_ARCHIVE="$2"; shift 2 ;;
    --archive-sha256) ARCHIVE_SHA256="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown arg: $1" >&2; usage >&2; exit 2 ;;
  esac
done

RELEASE_MGR="$APP_ROOT/scripts/deploy/release_manager.py"
PREFLIGHT="$APP_ROOT/scripts/deploy/preflight.py"
BACKUP_SCRIPT="$APP_ROOT/scripts/deploy/backup_mysql.sh"

echo "[DEPLOY] Step 1/6: Preflight validation (project=$PROJECT_NAME, apply=$APPLY)..."
python3 "$PREFLIGHT" --env-file "$ENV_FILE"
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" config --quiet

if [[ "$APPLY" != "true" ]]; then
  echo "[DEPLOY] Dry-run/plan passed. No containers, volumes, or state modified. Pass --apply to execute."
  exit 0
fi

if [[ -z "$RELEASE_ID" ]]; then
  RELEASE_ID="$(git -C "$REPO_ROOT" rev-parse --short HEAD 2>/dev/null || date -u +%Y%m%dT%H%M%SZ)"
fi

mkdir -p "$STATE_DIR"
LOCK_FILE="$STATE_DIR/deploy.lock"
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "[DEPLOY] ERROR: Another deployment holds $LOCK_FILE. Refusing concurrent deploy." >&2
  exit 3
fi

CURRENT_STAGE="INIT"
on_error() {
  local rc=$?
  echo "[DEPLOY] ERROR at stage $CURRENT_STAGE (exit=$rc)" >&2
  if [[ "$CURRENT_STAGE" == "MIGRATING" ]]; then
    python3 "$RELEASE_MGR" --state-dir "$STATE_DIR" transition \
      --state RECOVERY_REQUIRED --release-id "$RELEASE_ID" --image-digest "$IMAGE_DIGEST" \
      --note "Interrupted/failed during migration; manual DB verification required." || true
  elif [[ "$CURRENT_STAGE" != "INIT" ]]; then
    python3 "$RELEASE_MGR" --state-dir "$STATE_DIR" transition \
      --state FAILED --release-id "$RELEASE_ID" --image-digest "$IMAGE_DIGEST" \
      --note "Failed at stage $CURRENT_STAGE (exit=$rc)" || true
  fi
  exit "$rc"
}
trap on_error ERR

CURRENT_STAGE="STARTED"
python3 "$RELEASE_MGR" --state-dir "$STATE_DIR" transition \
  --state STARTED --release-id "$RELEASE_ID" --image-digest "$IMAGE_DIGEST" \
  --note "Starting immutable pull-only deployment for $PROJECT_NAME"

echo "[DEPLOY] Step 2/6: Pre-deploy MySQL backup (never skips existing DB volume)..."
CURRENT_STAGE="BACKUP"
DB_VOL="${PROJECT_NAME}_mysql_prod_data"
if docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" ps --status running mysql-db | grep -q mysql-db; then
  ENV_FILE="$ENV_FILE" PROJECT_NAME="$PROJECT_NAME" bash "$BACKUP_SCRIPT"
  python3 "$RELEASE_MGR" --state-dir "$STATE_DIR" transition \
    --state BACKUP_OK --release-id "$RELEASE_ID" --image-digest "$IMAGE_DIGEST" --note "Live DB backup verified"
elif docker volume inspect "$DB_VOL" >/dev/null 2>&1; then
  echo "[DEPLOY] Existing DB volume $DB_VOL found while mysql-db is stopped; starting mysql-db (--no-build) for mandatory pre-deploy backup..."
  docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --no-build --wait mysql-db
  ENV_FILE="$ENV_FILE" PROJECT_NAME="$PROJECT_NAME" bash "$BACKUP_SCRIPT"
  python3 "$RELEASE_MGR" --state-dir "$STATE_DIR" transition \
    --state BACKUP_OK --release-id "$RELEASE_ID" --image-digest "$IMAGE_DIGEST" --note "Stopped-volume DB backup verified"
else
  echo "[DEPLOY] First-time install detected (no existing $DB_VOL volume)."
fi

echo "[DEPLOY] Step 3/6: Pulling/importing immutable images (NO build on 2 GB VPS)..."
CURRENT_STAGE="PULL"
if [[ -n "$OFFLINE_ARCHIVE" ]]; then
  if [[ -n "$ARCHIVE_SHA256" ]]; then
    echo "${ARCHIVE_SHA256}  ${OFFLINE_ARCHIVE}" | sha256sum -c -
  fi
  docker load -i "$OFFLINE_ARCHIVE"
else
  docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" pull mysql-db core-api caddy
fi

echo "[DEPLOY] Step 4/6: Starting MySQL and running one-shot migration (--no-build)..."
CURRENT_STAGE="MIGRATING"
python3 "$RELEASE_MGR" --state-dir "$STATE_DIR" transition \
  --state MIGRATION_STARTED --release-id "$RELEASE_ID" --image-digest "$IMAGE_DIGEST" --note "Running one-shot db-migrate"
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --no-build --wait mysql-db
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" run --rm --no-deps db-migrate
python3 "$RELEASE_MGR" --state-dir "$STATE_DIR" transition \
  --state MIGRATION_OK --release-id "$RELEASE_ID" --image-digest "$IMAGE_DIGEST" --note "Migration completed"

echo "[DEPLOY] Step 5/6: Starting application stack (--no-build --wait)..."
CURRENT_STAGE="STARTING"
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --no-build --wait core-api caddy
python3 "$RELEASE_MGR" --state-dir "$STATE_DIR" transition \
  --state SERVICES_STARTED --release-id "$RELEASE_ID" --image-digest "$IMAGE_DIGEST" --note "Services healthy"

echo "[DEPLOY] Step 6/6: Readiness smoke check..."
CURRENT_STAGE="SMOKE"
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T core-api \
  python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health/ready', timeout=5).read().decode())"
python3 "$RELEASE_MGR" --state-dir "$STATE_DIR" transition \
  --state SMOKE_OK --release-id "$RELEASE_ID" --image-digest "$IMAGE_DIGEST" --note "Readiness verified"
python3 "$RELEASE_MGR" --state-dir "$STATE_DIR" transition \
  --state COMMITTED --release-id "$RELEASE_ID" --image-digest "$IMAGE_DIGEST" --note "Release committed"

echo "[DEPLOY] Stack is healthy, committed (release=$RELEASE_ID), and ready."
