#!/usr/bin/env bash
# Changes the sa password of an existing SQL Server volume to SA_PASSWORD from .env, keeping the data.
# Passwords travel over stdin and the container environment, never on a command line.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
tools/init-env.sh
docker compose up -d db
read -rsp "Previous sa password: " previousPassword; echo
containerScript='
IFS= read -r SQLCMDPASSWORD; export SQLCMDPASSWORD
sqlcmd=/opt/mssql-tools18/bin/sqlcmd
for attempt in $(seq 1 30); do $sqlcmd -S localhost -U sa -C -b -Q "SELECT 1" >/dev/null 2>&1 && break; sleep 2; done
printf "ALTER LOGIN sa WITH PASSWORD = N\x27%s\x27;\nGO\n" "$MSSQL_SA_PASSWORD" |
  $sqlcmd -S localhost -U sa -C -b'
printf '%s\n' "$previousPassword" | docker compose exec -T db bash -c "$containerScript"
echo "sa password rotated. Start the stack with: docker compose up --build"
