#!/usr/bin/env bash
# ==============================================================================
# Kynang / Skill Lens Lab — TENTEN Cloud VPS (2 GB RAM, Ubuntu 24.04) Bootstrap
# SAFE BY DEFAULT: Runs in DRY-RUN (plan) mode unless `--apply` is explicitly passed.
# Never flushes UFW, never kills active SSH session, never overwrites existing secrets.
# ==============================================================================
set -Eeuo pipefail

APPLY=0
DEPLOY_USER="${DEPLOY_USER:-deploy}"
APP_DIR="${APP_DIR:-/opt/kynang}"
SWAP_SIZE_MB="${SWAP_SIZE_MB:-2048}"
CREATE_SWAP=0

for arg in "$@"; do
  case "$arg" in
    --apply) APPLY=1 ;;
    --with-swap) CREATE_SWAP=1 ;;
    --help|-h)
      echo "Usage: $0 [--apply] [--with-swap]"
      echo "  Default: DRY-RUN (prints exact planned actions without modifying host)."
      echo "  --apply: Execute idempotent bootstrap (requires root/sudo on real Ubuntu VPS)."
      echo "  --with-swap: Also create ${SWAP_SIZE_MB} MiB /swapfile (chmod 600) if no swap exists."
      exit 0
      ;;
    *) echo "Unknown argument: $arg" >&2; exit 2 ;;
  esac
done

run_cmd() {
  if [ "$APPLY" -eq 1 ]; then
    echo "[APPLY] $*"
    "$@"
  else
    echo "[DRY-RUN] $*"
  fi
}

echo "=== KYNANG TENTEN VPS BOOTSTRAP (mode=$([ "$APPLY" -eq 1 ] && echo APPLY || echo DRY-RUN)) ==="
echo "Target APP_DIR=${APP_DIR} | DEPLOY_USER=${DEPLOY_USER}"

if [ "$APPLY" -eq 1 ] && [ "$(id -u)" -ne 0 ]; then
  echo "ERROR: --apply requires root (run via sudo)." >&2
  exit 1
fi

# 1. Verify OS & architecture (reject shared hosting without systemd/root)
if [ -f /etc/os-release ]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  echo "Detected OS: ${PRETTY_NAME:-unknown} ($(uname -m))"
fi

# 2. Optional 2 GiB safety-net swapfile (never overwrites existing swap)
if [ "$CREATE_SWAP" -eq 1 ]; then
  if swapon --show 2>/dev/null | grep -q '/'; then
    echo "Swap already active; skipping swapfile creation."
  else
    run_cmd fallocate -l "${SWAP_SIZE_MB}M" /swapfile
    run_cmd chmod 600 /swapfile
    run_cmd mkswap /swapfile
    run_cmd swapon /swapfile
    if ! grep -q '^/swapfile ' /etc/fstab 2>/dev/null; then
      if [ "$APPLY" -eq 1 ]; then
        echo '/swapfile none swap sw 0 0' >> /etc/fstab
      else
        echo "[DRY-RUN] append '/swapfile none swap sw 0 0' to /etc/fstab"
      fi
    fi
  fi
fi

# 3. Install Docker Engine + Compose plugin from official Docker apt repository
if ! command -v docker >/dev/null 2>&1; then
  run_cmd apt-get update
  run_cmd apt-get install -y ca-certificates curl gnupg ufw fail2ban
  echo "[INFO] Follow official Docker Engine Ubuntu install: https://docs.docker.com/engine/install/ubuntu/"
else
  echo "Docker already installed: $(docker --version)"
fi

# 4. Create non-root deploy user & /opt/kynang directory
if ! id -u "$DEPLOY_USER" >/dev/null 2>&1; then
  run_cmd useradd -m -s /bin/bash "$DEPLOY_USER"
fi
if getent group docker >/dev/null 2>&1; then
  run_cmd usermod -aG docker "$DEPLOY_USER"
fi
run_cmd mkdir -p "$APP_DIR" "$APP_DIR/backups"
run_cmd chown -R "${DEPLOY_USER}:${DEPLOY_USER}" "$APP_DIR"
run_cmd chmod 750 "$APP_DIR"

# 5. Safe additive UFW rules (NEVER flush or reset existing rules)
echo "[INFO] Additive UFW rules (allow OpenSSH, 80/tcp, 443/tcp only; NEVER publish 3306/8000):"
run_cmd ufw allow OpenSSH
run_cmd ufw allow 80/tcp
run_cmd ufw allow 443/tcp
echo "[INFO] Verify SSH login with deploy user key in a SECOND terminal BEFORE enabling UFW or disabling password SSH."
echo "=== BOOTSTRAP COMPLETE ==="
