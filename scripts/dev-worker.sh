#!/usr/bin/env bash
# Local API Worker on :8787 (Vite on :5173 proxies /api to it).
# Secrets come from Doppler (`strack` / `dev`) as process env: nothing is written to disk.
# Wrangler only picks up the keys declared in wrangler.jsonc `secrets.required` (+ `vars`).
# Without Doppler the Worker still runs; accounts are then reported as unavailable.
set -euo pipefail

app_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../apps/app" && pwd)"
cd "$app_dir"

# Apply pending migrations to the local D1 first (idempotent)
CI=true pnpm exec wrangler d1 migrations apply DB --local >/dev/null

if command -v doppler >/dev/null 2>&1 && doppler secrets --project strack --config dev --only-names >/dev/null 2>&1; then
  exec doppler run --project strack --config dev -- pnpm exec wrangler dev --port 8787 "$@"
fi

echo "Doppler (strack/dev) not available: starting without secrets, accounts disabled." >&2
exec pnpm exec wrangler dev --port 8787 "$@"
