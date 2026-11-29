#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
OUTPUT_DIR="$SCRIPT_DIR/generated"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required. Install Docker Desktop or Docker Engine first." >&2
  exit 1
fi

mkdir -p "$OUTPUT_DIR"

echo "This runs the official LiveKit VM configuration generator."
echo "Generated files stay under livekit/generated/ and are excluded from Git."
echo "Do not copy API secrets into chat or commit generated secret-bearing files."
docker pull livekit/generate
docker run --rm -it -v "$OUTPUT_DIR:/output" livekit/generate

echo
echo "Generation finished. Review the generated folder under:"
echo "$OUTPUT_DIR"
echo "Do not deploy until a suitable server, public IP, DNS, and firewall are ready."
