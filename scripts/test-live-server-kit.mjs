import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [readme, prepare, preflight, health, worker, wrangler, ignore] = await Promise.all([
  read("live-server/README.md"),
  read("live-server/scripts/prepare.sh"),
  read("live-server/scripts/preflight.sh"),
  read("live-server/scripts/healthcheck.sh"),
  read("cloudflare/live-storage-api.js"),
  read("cloudflare/wrangler-live.toml"),
  read("live-server/.gitignore")
]);

assert.match(readme, /LiveKit Server/);
assert.match(readme, /لا تنشئ جهازًا عامًا/);
assert.match(readme, /300/);
assert.match(prepare, /livekit\/generate/);
assert.match(preflight, /live\.bawabet-altamreed\.com/);
assert.match(health, /curl/);
assert.match(worker, /LIVEKIT_API_SECRET/);
assert.match(worker, /\/api\/live\/join/);
assert.match(wrangler, /LIVEKIT_WS_URL/);
assert.match(ignore, /\.env/);
assert.doesNotMatch(prepare + preflight + health + readme, /sk_[A-Za-z0-9]{20,}|secret_[A-Za-z0-9]{20,}/);

console.log("Bawabet Live Server Kit static checks passed.");
