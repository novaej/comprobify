#!/usr/bin/env bash
# Replaces comprobify_local with a copy of production (docs/guides/production-copy-locally.md).
# For a problem nothing else reproduces; `pnpm db:seed` is for everyday work. The copy is restored
# and cleaned in a database of its own, then swapped in, so a failure leaves the local data as it
# was and no running app sees production's queued jobs.
#   pnpm db:copy-production
# COPY_SOURCE_URL (no password in it) copies from elsewhere, such as a fork of production.
set -euo pipefail
{ set +x; } 2>/dev/null

container="${POSTGRES_CONTAINER:-postgres18}"
root="$(cd "$(dirname "$0")/../.." && pwd)"
copy=comprobify_copy
target=comprobify_local

fail() { echo "$1" >&2; exit 1; }

# One value as the app reads it: the environment first, then .env, as text (it isn't shell syntax).
setting() {
  if [[ -n "${!1+set}" ]]; then printf '%s' "${!1}"; return 0; fi
  [[ -f "$root/.env" ]] || return 0
  local line
  line="$(grep -E "^$1=" "$root/.env" | tail -n 1)" || return 0
  line="${line#*=}"
  line="${line%\"}" && line="${line#\"}"
  line="${line%\'}" && line="${line#\'}"
  printf '%s' "$line"
}

# CLAUDE.md mistake 13: nothing run on the copy may reach a buyer, a company or SRI.
[[ "$(setting APP_ENV)" == local ]] || fail "APP_ENV must be local."
[[ "$(setting SRI_MOCK_MODE)" == true ]] || fail "Set SRI_MOCK_MODE=true in .env first."
[[ "$(setting WEBHOOKS_DISABLED)" == true ]] || fail "Set WEBHOOKS_DISABLED=true in .env first."
case "$(setting EMAIL_PROVIDER)" in
  log | none) ;;
  *) fail "Set EMAIL_PROVIDER=log (or none) in .env first." ;;
esac
[[ -z "$(setting PAYPHONE_TOKEN)" ]] ||
  echo "PAYPHONE_TOKEN is set: go on only if it is a sandbox one."

owner_url="$(setting MIGRATION_DATABASE_URL)"
app_url="$(setting DATABASE_URL)"
for url in "$owner_url" "$app_url"; do
  [[ "$url" =~ @(localhost|127\.0\.0\.1)(:[0-9]+)?/$target$ ]] ||
    fail "DATABASE_URL and MIGRATION_DATABASE_URL must end in localhost/$target."
done

source_url="${COPY_SOURCE_URL:-}"
if [[ -z "$source_url" ]]; then
  read -r -p "Production database host: " host
  [[ "$host" =~ ^[A-Za-z0-9.-]+$ ]] || fail "That is not a host name."
  source_url="postgresql://doadmin@$host:25060/comprobify_production_db?sslmode=require"
fi
read -rs -p "Its password: " source_password; echo
read -r -p "This replaces everything in $target. Type 'local' to confirm: " answer
[[ "$answer" == local ]] || fail "Nothing was changed."

admin() { docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
drop_copy() { admin -d postgres -c "DROP DATABASE IF EXISTS $copy WITH (FORCE)" 2>/dev/null; }
finished=
cleanup() {
  [[ -n "$finished" ]] && return
  drop_copy || true
  echo "Stopped: $target was not changed." >&2
}
trap cleanup EXIT

# DigitalOcean's Postgres marks every column with a setting of its own (pg_attver), which any other
# Postgres refuses. Dropped outside the tables' data only, so no row is ever touched.
without_provider_settings() {
  LC_ALL=C awk '
    copying { print; if ($0 == "\\.") copying = 0; next }
    /^COPY .* FROM stdin;$/ { copying = 1 }
    /^ALTER TABLE ONLY .* ALTER COLUMN .* SET \(pg_attver=[0-9]+\);$/ { next }
    { print }'
}

drop_copy
admin -d postgres \
  -c "CREATE DATABASE $copy OWNER comprobify_owner" \
  -c "REVOKE ALL ON DATABASE $copy FROM PUBLIC" \
  -c "GRANT CONNECT ON DATABASE $copy TO comprobify_app"

echo "Copying..."
# Streamed, so production's data is never a file on disk. Grants are kept: the app's rights and
# its boot check depend on them.
PGPASSWORD="$source_password" docker exec -i -e PGPASSWORD "$container" \
  pg_dump "$source_url" --no-owner --format=plain |
  without_provider_settings |
  docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 -qAt -o /dev/null -d "$copy" \
    -c "SET ROLE comprobify_owner" -f -

# Production's queued work and signed-in people stay in production. Two-step is turned off, since
# production's AUTH_SECRET is never asked for; nor is its certificate key, so no signature opens.
admin -d "$copy" -c "BEGIN" -c "DELETE FROM pgboss.job" -c "DELETE FROM sessions" \
  -c "DELETE FROM verifications" -c "DELETE FROM two_factors" \
  -c "UPDATE users SET two_factor_enabled = false" -c "DELETE FROM jwks" -c "COMMIT"

copy_owner_url="${owner_url%"$target"}$copy"
cd "$root"
MIGRATION_DATABASE_URL="$copy_owner_url" LOG_LEVEL=warn \
  pnpm --silent --filter @comprobify/worker db:migrate

admin -d postgres -c "DROP DATABASE IF EXISTS $target WITH (FORCE)"
finished=1
admin -d postgres -c "ALTER DATABASE $copy RENAME TO $target" ||
  fail "The copy is ready as $copy but could not be renamed to $target."
echo "$target is now a copy of production. Sign in with your production password."
echo "Remove your IP from the cluster's trusted sources, and run 'pnpm db:reset local' when done."
