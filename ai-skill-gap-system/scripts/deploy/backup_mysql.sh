#!/usr/bin/env bash
# Consistent MySQL 8.0 backup script for Kynang Production VPS (Section 7.1).
# Uses mysqldump --single-transaction inside container without leaking passwords in argv.
set -Eeuo pipefail

ENV_FILE="${ENV_FILE:-/opt/kynang/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-ai-skill-gap-system/infra/production/compose.yml}"
PROJECT_NAME="${PROJECT_NAME:-kynang-production}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/kynang}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: ENV_FILE not found: $ENV_FILE" >&2
  exit 2
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TMP_FILE="${BACKUP_DIR}/.kynang_${TIMESTAMP}.sql.gz.tmp"
OUT_FILE="${BACKUP_DIR}/kynang_${TIMESTAMP}.sql.gz"
SHA_FILE="${OUT_FILE}.sha256"

trap 'rm -f "$TMP_FILE"' ERR

echo "[BACKUP] Starting consistent MySQL dump -> ${OUT_FILE}"
docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T mysql-db \
  sh -ec 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump --single-transaction --routines --triggers --events --default-character-set=utf8mb4 --quick -u root "$MYSQL_DATABASE"' \
  | gzip -9 > "$TMP_FILE"

gzip -t "$TMP_FILE"
chmod 600 "$TMP_FILE"
mv "$TMP_FILE" "$OUT_FILE"
sha256sum "$OUT_FILE" > "$SHA_FILE"
chmod 600 "$SHA_FILE"

echo "[BACKUP] Verified archive: ${OUT_FILE}"
find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'kynang_*.sql.gz' -o -name 'kynang_*.sql.gz.sha256' \) -mtime +"$RETENTION_DAYS" -delete
echo "[BACKUP] Completed successfully (retention=${RETENTION_DAYS}d)."
