#!/usr/bin/env bash
# Creates .env from .env.example and fills any empty database password with a random one.
set -euo pipefail
repoRoot="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
envFile="$repoRoot/.env"
[ -f "$envFile" ] || cp "$repoRoot/.env.example" "$envFile"
chmod 600 "$envFile"
for name in SA_PASSWORD REINSURANCE_DB_PASSWORD; do
  if ! grep -q "^$name=" "$envFile"; then echo "$name=" >> "$envFile"; fi
  if grep -q "^$name=[[:space:]]*$" "$envFile"; then
    generated="Rw1_$(openssl rand -hex 16)"
    sed -i.bak "s|^$name=.*|$name=$generated|" "$envFile" && rm -f "$envFile.bak"
    echo "Generated $name in .env"
  fi
done
