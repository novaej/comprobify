# Getting Started

## 1. Prerequisites

- Node.js 24 (`nvm use` reads `.nvmrc`)
- Docker
- `xmllint`, for SRI XML: part of macOS; `apt install libxml2-utils` on Debian and Ubuntu
- pnpm, through Corepack:

```bash
corepack enable
```

## 2. Install

```bash
pnpm install
```

## 3. Configure the environment

```bash
cp .env.example .env
```

The defaults work locally. An empty value counts as unset, and a process refuses to start if a value is invalid, listing every problem.

## 4. Set up the database

The app needs PostgreSQL 18 in a local container named `postgres18`. Other projects can share it, so skip this command if you already have one:

```bash
docker run --name postgres18 \
  -e POSTGRES_PASSWORD=postgres \
  -v postgres18_data:/var/lib/postgresql \
  -p 5432:5432 \
  -d postgres:18
```

Give it a few seconds to start, then create the roles and databases and apply the migrations:

```bash
pnpm db:setup
pnpm db:migrate
```

`pnpm db:setup` is safe to re-run. It creates `comprobify_owner`, `comprobify_app` and three databases: `comprobify_local` for `pnpm dev`, `comprobify_test` for the integration tests, and `comprobify_e2e` for the E2E tests and the Docker stack. Set `POSTGRES_CONTAINER` if your container has a different name.

**A container set up before ADR-050** has the old names: this repo's `comprobify_erp_*` roles and databases, and possibly the previous system's `comprobify_app`, `comprobify_local` and `comprobify_test`. Stop `pnpm dev`, drop the previous system's databases and roles, then rename this repo's in place, which keeps your data:

```bash
docker exec postgres18 psql -U postgres -c "DROP DATABASE IF EXISTS comprobify_local" -c "DROP DATABASE IF EXISTS comprobify_test" \
  -c "DROP DATABASE IF EXISTS comprobify_web_local" -c "DROP DATABASE IF EXISTS comprobify_web_test" \
  -c "DROP ROLE IF EXISTS comprobify_app" -c "DROP ROLE IF EXISTS comprobify_web_app" \
  -c "ALTER ROLE comprobify_erp_owner RENAME TO comprobify_owner" -c "ALTER ROLE comprobify_erp_app RENAME TO comprobify_app" \
  -c "ALTER DATABASE comprobify_erp_local RENAME TO comprobify_local" -c "ALTER DATABASE comprobify_erp_test RENAME TO comprobify_test" \
  -c "ALTER DATABASE comprobify_erp_e2e RENAME TO comprobify_e2e"
```

Then change the names in `.env` to match `.env.example`. The passwords are kept: they are SCRAM, which doesn't depend on the role's name.

To start any of them over, `pnpm db:reset <local|test|e2e|all>` drops it, creates it again and migrates it. Nothing in the app deletes data, so this is how to clear it locally. Resetting `local` asks you to type its name first (or pass `--yes`), since it holds your own accounts and companies. `pnpm db:seed` does the same to the local one and fills it with made-up companies, documents and orders ([docs/guides/demo-data.md](docs/guides/demo-data.md)).

## 5. Check the setup

```bash
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm test:integration
```

`pnpm test:integration` migrates `comprobify_test` itself, and refuses any database whose name doesn't end in `_test`.

## 6. Run the app

```bash
pnpm dev
```

This starts the web app on http://localhost:3000/es and the worker. Create an account at http://localhost:3000/es/register: without Mailgun settings, the worker logs each email, including the verification link, instead of sending it. To set up a company without your real signature, make a test one with `pnpm test-certificate 1712345678001` (any RUC with a valid structure; the password is `secret`) and upload it during onboarding. `.p12` files are git-ignored. The worker logs `Worker started`, then a `Heartbeat` every 5 minutes. `pnpm test-certificate <ruc> 10` makes one that expires in 10 days, to see the expiry notices. Scheduled jobs (the certificate check, the quota watch, retention, the nightly stock check) run at their times; `pnpm run-job <queue>` runs one now, with the worker up. http://localhost:3000/health answers `{"status":"ok"}` when the database and job queue are reachable.

Both refuse to start if the env is invalid or the database role could bypass RLS.

## 7. Run the Docker stack

```bash
pnpm stack:up
```

This builds the image and runs migrate, web, worker and Caddy on http://localhost:8080, against `comprobify_e2e` on the same `postgres18` container, so it doesn't touch what you create with `pnpm dev`. `pnpm stack:down` stops it. See [docs/deployment.md](docs/deployment.md).

## 8. Run the E2E smoke test

```bash
pnpm --filter @comprobify/e2e-tests exec playwright install chromium   # once
pnpm build
pnpm test:e2e
```

The tests run against `comprobify_e2e` and migrate it first; each run leaves its accounts and companies there, and `pnpm db:reset e2e` clears them. To test the Docker stack instead: `E2E_BASE_URL=http://localhost:8080 pnpm test:e2e`. More in [docs/guides/testing.md](docs/guides/testing.md).
