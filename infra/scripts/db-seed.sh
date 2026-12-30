#!/usr/bin/env bash
# Resets comprobify_local and fills it with made-up companies (docs/guides/demo-data.md). Super
# admins are carried over with their password and two-step; without one, it asks for an email.
#   pnpm db:seed [--yes]
set -euo pipefail

container="${POSTGRES_CONTAINER:-postgres18}"
root="$(cd "$(dirname "$0")/../.." && pwd)"
name=local
database="comprobify_$name"

# Not attached to the terminal, or it would swallow what is typed at the prompts.
psql_in() { docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
ask_db() { psql_in "$@" </dev/null; }

kept=
exists="$(ask_db -d postgres -c "SELECT count(*) FROM pg_database WHERE datname = '$database'")"
if [[ "$exists" == 1 && -n "$(ask_db -d "$database" -c "SELECT to_regclass('public.two_factors')")" ]]; then
  # NULL, printed as nothing, when there is no super admin.
  kept="$(ask_db -d "$database" -c "
    WITH admins AS (SELECT * FROM users WHERE is_super_admin)
    SELECT json_build_object(
      'users', json_agg(a),
      'accounts', (SELECT coalesce(json_agg(x), '[]') FROM accounts x WHERE x.user_id IN (SELECT id FROM admins)),
      'two_factors', (SELECT coalesce(json_agg(x), '[]') FROM two_factors x WHERE x.user_id IN (SELECT id FROM admins)))
    FROM admins a HAVING count(*) > 0")"
fi
admin=()
if [[ -z "$kept" ]]; then
  read -r -p "Email of your account, to be the super admin: " email
  [[ "$email" == *@*.* ]] || { echo "That is not an email." >&2; exit 1; }
  admin=(--super-admin "$email")
fi

bash "$root/infra/scripts/db-reset.sh" "$name" "${1:-}"

if [[ -n "$kept" ]]; then
  # By stdin, never an argument: it holds password hashes. Dollar-quoted, so any name is safe.
  tag="kept$RANDOM$RANDOM"
  psql_in -d "$database" --single-transaction <<SQL
CREATE TEMP TABLE kept AS SELECT \$$tag\$$kept\$$tag\$::json AS data;
INSERT INTO users SELECT r.* FROM kept, json_populate_recordset(NULL::users, data->'users') r;
INSERT INTO accounts SELECT r.* FROM kept, json_populate_recordset(NULL::accounts, data->'accounts') r;
INSERT INTO two_factors SELECT r.* FROM kept, json_populate_recordset(NULL::two_factors, data->'two_factors') r;
SQL
  echo "Kept the super admin accounts."
fi

cd "$root"
pnpm --silent --filter @comprobify/worker db:seed ${admin[@]+"${admin[@]}"}
