#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker Engine is required. Install Docker on the Linux host first." >&2
  exit 1
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose plugin is required." >&2
  exit 1
fi

echo "This runs the official interactive LiveKit VM configuration generator."
echo "Use live.bawabet-altamreed.com and turn.bawabet-altamreed.com when prompted."
echo "Generated files can contain secrets. Do not commit or share them."
read -r -p "Continue? [y/N] " answer
case "$answer" in
  y|Y|yes|YES) ;;
  *) echo "Cancelled."; exit 0 ;;
esac

docker pull livekit/generate
docker run --rm -it -v "$ROOT:/output" livekit/generate

echo
echo "Generation finished. Review the generated files before starting services."
echo "Run: ./scripts/preflight.sh"
