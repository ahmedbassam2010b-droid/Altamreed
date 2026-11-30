#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
fail=0
ok(){ printf 'OK   %s\n' "$1"; }
warn(){ printf 'WARN %s\n' "$1"; }
bad(){ printf 'FAIL %s\n' "$1"; fail=1; }

command -v docker >/dev/null 2>&1 && ok "Docker installed" || bad "Docker is missing"
if docker compose version >/dev/null 2>&1; then ok "Docker Compose plugin available"; else bad "Docker Compose plugin is missing"; fi

for host in live.bawabet-altamreed.com turn.bawabet-altamreed.com; do
  if getent ahostsv4 "$host" >/dev/null 2>&1; then
    ip="$(getent ahostsv4 "$host" | awk 'NR==1{print $1}')"
    ok "$host resolves to $ip"
  else
    warn "$host does not resolve yet (create the public DNS A record)"
  fi
done

if [[ -f docker-compose.yaml || -f docker-compose.yml || -f compose.yaml || -f compose.yml ]]; then
  ok "Generated Compose file found"
else
  warn "No generated Compose file found; run ./scripts/prepare.sh on the public Linux host"
fi

if command -v ss >/dev/null 2>&1; then
  ss -lnt | grep -Eq ':(80|443|7881)\b' && ok "At least one expected TCP listener is present" || warn "No expected TCP listener detected yet"
else
  warn "ss not installed; skipped local TCP listener check"
fi

if (( fail )); then exit 1; fi
echo "Preflight completed. Warnings may be expected before DNS and services are configured."
