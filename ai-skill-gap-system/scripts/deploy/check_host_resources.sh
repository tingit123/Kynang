#!/usr/bin/env bash
# ==============================================================================
# Kynang / Skill Lens Lab — Read-Only Host Resource & VPS Eligibility Checker
# Verifies OS, architecture, usable RAM, swap, disk, cgroup v2, Docker, ports,
# and detects shared hosting vs real Linux Cloud VPS (TENTEN 2 GB RAM target).
# ==============================================================================
set -Eeuo pipefail

echo "=== KYNANG HOST RESOURCE CHECK (READ-ONLY) ==="
echo "Timestamp (UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "User: $(id)"
echo "Arch: $(uname -m) | Kernel: $(uname -r)"
if [ -f /etc/os-release ]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  echo "OS: ${PRETTY_NAME:-unknown}"
fi

echo "--- CPU & Memory ---"
echo "vCPU cores: $(nproc 2>/dev/null || echo unknown)"
free -m || true
swapon --show 2>/dev/null || echo "Swap: none"

MEM_TOTAL_MB=$(awk '/MemTotal:/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)
MEM_AVAIL_MB=$(awk '/MemAvailable:/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 0)
echo "Usable MemTotal=${MEM_TOTAL_MB} MiB | MemAvailable=${MEM_AVAIL_MB} MiB"

echo "--- Disk ---"
df -h / || true

echo "--- Cgroup & Docker ---"
if [ -f /sys/fs/cgroup/cgroup.controllers ]; then
  echo "cgroup v2: ENABLED ($(cat /sys/fs/cgroup/cgroup.controllers))"
else
  echo "cgroup v2: NOT DETECTED (legacy cgroup v1 or restricted container/shared hosting)"
fi

if command -v docker >/dev/null 2>&1; then
  docker version --format 'Docker Client={{.Client.Version}} Server={{.Server.Version}}' 2>&1 || true
  docker compose version 2>&1 || true
else
  echo "Docker: NOT INSTALLED"
fi

echo "--- Listening TCP Ports (80, 443, 3306, 8000) ---"
ss -lntup 2>/dev/null | grep -E ':(80|443|3306|8000)\b' || echo "No listeners on 80/443/3306/8000 (or insufficient privilege to view PIDs)"

echo "--- Eligibility Verdict ---"
if [ "${MEM_TOTAL_MB}" -lt 1700 ]; then
  echo "WARN: Usable RAM (${MEM_TOTAL_MB} MiB) is below 1700 MiB minimum for MySQL 8 + FastAPI + Caddy."
  exit 2
fi
if [ ! -w /etc/os-release ] && ! sudo -n true 2>/dev/null && [ "$(id -u)" -ne 0 ]; then
  echo "INFO: Non-root user without passwordless sudo (normal for deploy user; root/sudo required only for initial bootstrap)."
fi
echo "OK: Host meets baseline inspection checks for 2 GB Cloud VPS profile."
