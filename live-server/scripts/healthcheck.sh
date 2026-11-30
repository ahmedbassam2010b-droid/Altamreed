#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
compose_file=""
for f in docker-compose.yaml docker-compose.yml compose.yaml compose.yml; do
  if [[ -f "$f" ]]; then compose_file="$f"; break; fi
done
if [[ -z "$compose_file" ]]; then
  echo "No generated Compose file found. Run ./scripts/prepare.sh first." >&2
  exit 1
fi

echo "== Container status =="
docker compose -f "$compose_file" ps
if docker compose -f "$compose_file" ps --status running --services | grep -q .; then
  echo "At least one service is running."
else
  echo "No Compose services are running." >&2
  exit 1
fi

echo
echo "== Public DNS/TLS check =="
for host in live.bawabet-altamreed.com turn.bawabet-altamreed.com; do
  if ! getent ahostsv4 "$host" >/dev/null 2>&1; then
    echo "FAIL DNS: $host" >&2
    exit 1
  fi
done
if command -v curl >/dev/null 2>&1; then
  code="$(curl --connect-timeout 8 --max-time 15 -sS -o /dev/null -w '%{http_code}' https://live.bawabet-altamreed.com/ || true)"
  if [[ "$code" =~ ^[1-5][0-9][0-9]$ ]]; then
    echo "HTTPS/TLS reachable (HTTP $code). A non-2xx root response can be normal for an API endpoint."
  else
    echo "FAIL HTTPS/TLS handshake to live.bawabet-altamreed.com" >&2
    exit 1
  fi
else
  echo "curl is required for the HTTPS check." >&2
  exit 1
fi

echo
echo "Basic health checks passed. This does not measure concurrent WebRTC capacity."
