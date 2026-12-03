#!/usr/bin/env bash
# Apply every migration (and optionally the reference seed) in order,
# all in one transaction. Usage:
#   DATABASE_URL=postgres://user:pass@host:5432/need ./db/migrate.sh [--seed]
set -euo pipefail
cd "$(dirname "$0")"
: "${DATABASE_URL:?set DATABASE_URL}"

files=(migrations/*.sql)
[[ "${1:-}" == "--seed" ]] && files+=(seed/*.sql)

{ echo 'BEGIN;'; for f in "${files[@]}"; do echo "\\echo $f"; echo "\\i $f"; done; echo 'COMMIT;'; } \
  | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q
