#!/usr/bin/env bash
# Safe MySQL restore script (Section 7.1).
# Refuses to run without explicit --archive, --target-project, and --confirm-restore.
set -Eeuo pipefail

ARCHIVE=""
TARGET_PROJECT=""
ENV_FILE="${ENV_FILE:-/opt/kynang/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-ai-skill-gap-system/infra/production/compose.yml}"
CONFIRM="false"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --archive) ARCHIVE="$2"; shift 2 ;;
    --target-project) TARGET_PROJECT="$2"; shift 2 ;;
    --env-file) ENV_FILE="$2"; shift 2 ;;
    --compose-file) COMPOSE_FILE="$2"; shift 2 ;;
    --confirm-restore) CONFIRM="true"; shift ;;
    *) echo "Unknown arg: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "$ARCHIVE" || -z "$TARGET_PROJECT" || "$CONFIRM" != "true" ]]; then
  echo "Usage: $0 --archive <file.sql.gz> --target-project <compose-project> --confirm-restore [--env-file <path>]" >&2
  exit 2
fi

if [[ ! -f "$ARCHIVE" ]]; then
  echo "ERROR: Archive not found: $ARCHIVE" >&2
  exit 2
fi

if [[ -f "${ARCHIVE}.sha256" ]]; then
  echo "[RESTORE] Verifying SHA-256 checksum..."
  sha256sum -c "${ARCHIVE}.sha256"
fi

echo "[RESTORE] Verifying gzip integrity..."
gzip -t "$ARCHIVE"

echo "[RESTORE] Restoring ${ARCHIVE} into project=${TARGET_PROJECT}..."
gunzip -c "$ARCHIVE" | docker compose -p "$TARGET_PROJECT" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T mysql-db \
  sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql --default-character-set=utf8mb4 -u root "$MYSQL_DATABASE"'

echo "[RESTORE] Completed successfully into project=${TARGET_PROJECT}."
