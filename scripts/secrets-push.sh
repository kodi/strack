#!/usr/bin/env bash
# Pushes the Worker secrets declared in apps/app/wrangler.jsonc (`secrets.required`) from
# Doppler to Cloudflare. Values travel Doppler → stdin → wrangler; they never touch disk or
# the terminal. Usage: scripts/secrets-push.sh [doppler-config]   (default: prd)
set -euo pipefail

config="${1:-prd}"
app_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../apps/app" && pwd)"
cd "$app_dir"

# Secret names from wrangler.jsonc (JSONC: strip comments and trailing commas)
names="$(node -e '
  const src = require("fs").readFileSync("wrangler.jsonc", "utf8")
    .replace(/^\s*\/\/.*$/gm, "").replace(/,(\s*[}\]])/g, "$1");
  console.log(JSON.parse(src).secrets.required.join(","));
')"

# Held in memory only, so a missing key aborts before anything reaches Cloudflare
payload="$(doppler secrets download --project strack --config "$config" --no-file --format json \
  | node -e '
      const names = process.argv[1].split(",");
      let raw = "";
      process.stdin.on("data", (d) => (raw += d)).on("end", () => {
        const all = JSON.parse(raw);
        const missing = names.filter((n) => !all[n]);
        if (missing.length) {
          console.error(`Missing in Doppler: ${missing.join(", ")}`);
          process.exit(1);
        }
        process.stdout.write(JSON.stringify(Object.fromEntries(names.map((n) => [n, all[n]]))));
      });
    ' "$names")"

echo "Pushing from Doppler strack/$config to Worker 'strack': ${names//,/ }" >&2
printf '%s' "$payload" | pnpm exec wrangler secret bulk
