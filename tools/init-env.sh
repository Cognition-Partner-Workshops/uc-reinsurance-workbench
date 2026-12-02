#!/usr/bin/env bash
# Creates .env from .env.example and fills any empty database password with a random one.
set -euo pipefail
repoRoot="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
envFile="$repoRoot/.env"
[ -f "$envFile" ] || cp "$repoRoot/.env.example" "$envFile"
chmod 600 "$envFile"
# A last line without a newline would otherwise have the next key appended to its value.
[ -z "$(tail -c1 "$envFile")" ] || echo >> "$envFile"
# SHA-256 of the sa password older revisions of this repository published; it must be replaced.
retiredHash="b53dc3af7cde877999623de8105875b10d02bc6638310c0854b6aaef6dcc16e9"
for name in SA_PASSWORD REINSURANCE_DB_PASSWORD; do
  if ! grep -q "^$name=" "$envFile"; then echo "$name=" >> "$envFile"; fi
  current="$(grep -m1 "^$name=" "$envFile" | cut -d= -f2-)"
  # Compare the value as Compose reads it: without a CRLF line ending, outer whitespace or quotes.
  current="$(printf '%s' "$current" | tr -d '\r' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'$/\1/")"
  currentHash="$(printf '%s' "$current" | openssl dgst -sha256 -r | cut -d' ' -f1)"
  if [ -z "${current//[[:space:]]/}" ] || [ "$currentHash" = "$retiredHash" ]; then
    generated="Rw1_$(openssl rand -hex 16)"
    sed -i.bak "s|^$name=.*|$name=$generated|" "$envFile" && rm -f "$envFile.bak"
    echo "Generated $name in .env"
  fi
done
