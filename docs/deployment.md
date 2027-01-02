# Deployment

How the system runs locally, on staging and in production (ADR-048). Backups, restoring and the quarterly drill are in [docs/guides/backups-and-restore.md](guides/backups-and-restore.md).

Every GitHub secret and variable, and each environment's `RUNTIME_ENV`, is listed in [deployment-reference.md](deployment-reference.md).

## Environments

| | Hosts | Droplet | Postgres | Deploys |
|---|---|---|---|---|
| local | `localhost:3000` (`pnpm dev`), `localhost:8080` (`pnpm stack:up`) | your machine | the `postgres18` container | — |
| staging | `staging.comprobify.com` (public pages), `app-staging.comprobify.com` (app) | `comprobify-staging`, `s-1vcpu-2gb`, `nyc1`, on demand | the staging cluster, created by hand | by hand (**Deploy to staging**): `main`'s newest commit that passed Main; a merge only applies Terraform when it changed `infra/terraform` (approved) |
| production | `comprobify.com`, `app.comprobify.com` (from cutover); `api.comprobify.com` later | `comprobify-production`, `s-1vcpu-2gb`, `nyc1` | the production cluster, created by hand | a published `vX.Y.Z` Release (approved) |

Each environment is off until its repository variable is `true`: `STAGING_INFRA_ENABLED`, `PRODUCTION_INFRA_ENABLED`. While off, neither Terraform nor the deploy runs. Production stays live; staging is switched on when something needs testing and off again after (`docs/guides/git-flow.md`, ADR-051).

## One image, three commands

`Dockerfile` builds one image (ADR-001). The command picks the process:

| Process | Working directory | Command |
|---|---|---|
| web | `/app/apps/web` | `node_modules/.bin/next start` (the default) |
| worker | `/app/apps/worker` | `node --import tsx src/index.ts` |
| migrate | `/app/apps/worker` | `node --import tsx src/migrate.ts` |

The image runs as `node`, includes `xmllint` for SRI XSD validation, and pins `node:24-slim` by digest.

## Bringing an environment up

Done once per environment by the owner, in this order. Names in `backticks` are GitHub settings (Settings → Environments, or Secrets and variables → Actions).

1. **DigitalOcean.**
   - Check that the Project exists (`Comprobify Staging`, `Comprobify Production`): Terraform looks it up and never creates it.
   - Create the Postgres cluster in `nyc1` (PostgreSQL 18, the smallest size for staging, 22 connections: [ADR-054](adr/054-the-connection-budget.md) sets each process's share), with its three roles and database ([Database roles](#database-roles-on-a-new-server)), and add the droplet to its trusted sources once it exists.
   - Create a Spaces key for this repo's Terraform state (`comprobify-terraform-state`).
2. **Deploy key.** Run `ssh-keygen -t ed25519 -C comprobify-deploy-<env> -f ~/.ssh/comprobify_<env>`. Use one key per environment, never shared.
3. **GitHub, repository.** Set the secrets `TERRAFORM_SPACES_ACCESS_KEY_ID` and `TERRAFORM_SPACES_SECRET_ACCESS_KEY`.
4. **GitHub, two Environments per environment for Terraform** (ADR-051). The plan reads, the apply changes things, and only the apply waits for you.
   - **`<env>-plan`**, with no reviewer:
     - secrets `DO_TOKEN`, a DigitalOcean token with **Read Only** scope, and `CLOUDFLARE_TOKEN`, with **Zone → DNS: Read** on `comprobify.com`;
     - variable `INFRA_SSH_PUBLIC_KEY`, the `.pub` file's line.
   - **`<env>-infra`**, with the owner as required reviewer:
     - secrets `DO_TOKEN`, with full access, and `CLOUDFLARE_TOKEN`, with **DNS: Edit** on `comprobify.com`.
5. **Infrastructure.** Set the repository variable `<ENV>_INFRA_ENABLED=true`. Then start the **Infrastructure** workflow in GitHub Actions with `apply` (Actions → Infrastructure → Run workflow, or `gh workflow run infrastructure.yml -f environment=<env> -f action=apply`). Its plan job runs at once: read it in the log. The apply job then waits for **Review deployments → Approve**, and applies exactly that plan. A plan with nothing to change skips the apply. It holds the tokens, so nothing runs on your machine. Its output `reserved_ip` is the droplet's address. Wait three to five minutes for cloud-init.
6. **GitHub, `<env>` Environment.** Its deployment branches and tags: `main` only on staging, tags `v*` only on production.
   - Both `-infra` Environments and `production` get the owner as required reviewer (self-review allowed, since there is one). Every Terraform apply or destroy, and every production release, waits in Actions for **Review deployments → Approve**. Plans and staging's app deploy don't wait.
   - These rules exist only while the repository is public: GitHub's free plan has no Environment protection for a private one. Secrets keep working. Production is then held by `PRODUCTION_INFRA_ENABLED`, by publishing a Release, and by Terraform applying only from `main` or a manual run.
   - Secrets:
     - `DROPLET_IP`: the reserved IP.
     - `INFRA_SSH_PRIVATE_KEY`: the private key file.
     - `DATABASE_CA_CERT`: the cluster's CA certificate, `ca-certificate.crt` from its connection details. The deploy writes it beside the stack and mounts it in migrate, web and worker.
     - `RUNTIME_ENV`: the whole `.env`, one `NAME=value` per line. The deploy writes it to `/opt/comprobify/app.env` on the droplet; `/opt/comprobify/.env` holds only what Compose itself reads (the image, the hostnames, the limits). See [Environment](#environment): `APP_ENV`, `APP_URL`, `LANDING_URL`, both database URLs on the cluster's private host ending in `?sslmode=verify-full&sslrootcert=/etc/comprobify/db-ca.crt`, `AUTH_SECRET`, `CERT_ENCRYPTION_KEY`, Mailgun, `OPERATOR_RUC` and the rest.
   - No variables: the deploy reads the deploy user, the hostnames Caddy serves and the containers' limits (`web_memory`, `worker_memory`, `worker_cpus`) from the environment's `terraform.tfvars`, the one place they are set.
7. **First deploy.** Staging: run **Deploy to staging** (`gh workflow run deploy-staging.yml`). Production: publish a Release (`docs/guides/git-flow.md`).
8. **Check.** `https://app-staging.comprobify.com/health` answers `{"status":"ok"}`, and the public pages answer on the landing host. Then make the operator account a super admin (below).

**Tearing staging down:** run the **Infrastructure** workflow (staging, `destroy`: `gh workflow run infrastructure.yml -f environment=staging -f action=destroy`), then set `STAGING_INFRA_ENABLED=false`. The cluster is not Terraform's; delete it in DigitalOcean when it is no longer needed.

**Rebuilding a droplet** (after a cloud-init change, which is otherwise ignored): `terraform apply -replace=module.droplet.digitalocean_droplet.this` from the environment's folder. The reserved IP moves to the new droplet, so DNS and `DROPLET_IP` stay. Deploy again after it.

**Cutover** (production): the previous system's records for `comprobify.com` and `app.comprobify.com` were deleted with it, so production's apply creates its own (`manage_dns = true`). The first release migrates the empty database and starts the app; the data migration runs right after it, before anyone uses the app (ADR-049; the import was removed after it, ADR-080). With sign-up closed (ADR-059) nothing can be created in between. Production was cut over this way on 2026-12-17.

**In Cloudflare, by hand** (not Terraform's): a rate-limiting rule, `API per address`, blocks an address for 10 seconds past 100 requests in 10 seconds to `/v1/*` or `/mcp*`, so a flood or bad keys never reach the database's counter (ADR-067). The Free plan matches on the path only, not the host; those paths are the API host's, and the app host answers them 404 anyway. A plan's own API limit, at most 120 a minute, stays well under it.

Also by hand: `www.comprobify.com`, a proxied CNAME to `comprobify.com`, and the redirect rule `www to root`, which answers it with a 301 to the same path on `comprobify.com`. It never reaches the droplet, so it isn't in `hostnames`.

## Release order

`.github/workflows/deploy.yml` does this on staging and production; locally, `pnpm stack:up` does.

1. Run **migrate** to completion, as `comprobify_owner`. It also writes any legal text that changed in the repo as the draft of its next version; nothing reaches the companies or the public site until the super admin publishes it in **Administración → Documentos legales** (ADR-076). It sets `lock_timeout`, so a held lock fails it fast instead of blocking traffic. Close any SQL client on the database first (Appendix B, lesson 12).
2. Start **web** and **worker** with the new image, as `comprobify_app`.
3. Wait for `GET /health` to return 200 before routing traffic.

**Stopping.** A deploy replaces web and worker with `SIGTERM`.
- **Web:** `next start` stops taking requests and finishes the ones in flight before it exits. Its pg-boss only sends, with no schedules or workers, so nothing else needs closing.
- **Worker:** it lets running jobs finish for up to 30 seconds (pg-boss `stop`), then closes its pool.

Compose gives them 30 and 40 seconds (`stop_grace_period`), where Docker's default of 10 would cut a long request or a job halfway. A job cut short anyway is retried, since handlers are idempotent (rule 11).

**Rollback:** run **Release to production** from the previous tag (`gh workflow run production.yml --ref vX.Y.Z`). Migrations don't go back, which is why each one must leave the schema usable by the code before it.

Both web and worker refuse to start, with a list of problems, if the env is invalid or the role is a superuser, has `BYPASSRLS`, or would see an unprotected tenant table.

## Local stack

```bash
pnpm stack:up     # build, migrate, then web, worker and Caddy on http://localhost:8080
pnpm stack:down
```

It uses `comprobify_e2e` on the `postgres18` container on the host, through `host.docker.internal`, the same database as the E2E tests. `STACK_HTTP_PORT`, `STACK_DATABASE_URL`, `STACK_MIGRATION_DATABASE_URL` and `STACK_APP_URL` override the defaults. Logs are JSON.

## Database roles on a new server

Managed Postgres needs the three roles created by hand once, as an admin user (ADR-003). The names are fixed: the migrations grant to `comprobify_app` and `comprobify_system` by name (ADR-050). The database is `comprobify_staging_db` or `comprobify_production_db`. Use strong, unique passwords from the secret store:

```sql
CREATE ROLE comprobify_owner LOGIN PASSWORD '…' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE ROLE comprobify_app   LOGIN PASSWORD '…' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
CREATE DATABASE comprobify_<env>_db OWNER comprobify_owner;
REVOKE ALL ON DATABASE comprobify_<env>_db FROM PUBLIC;
GRANT CONNECT ON DATABASE comprobify_<env>_db TO comprobify_app;
```

**The system role** (ADR-056) has no login and no password: nobody connects as it. The app switches to it for system context, one transaction at a time, and never inherits it. DigitalOcean's panel only makes login users, so it is always created in SQL, as `doadmin`, after the app role exists and before the first deploy (migration 0079 stops until it exists):

```sql
CREATE ROLE comprobify_system NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
GRANT comprobify_system TO comprobify_app WITH INHERIT FALSE, SET TRUE;
```

Check it: this should show one row, `comprobify_system | f | f | f | f | t` (no login, no superuser, no BYPASSRLS, not inherited, the app can switch to it). The boot guard refuses to start otherwise.

```sql
SELECT r.rolname, r.rolcanlogin, r.rolsuper, r.rolbypassrls, m.inherit_option, m.set_option
FROM pg_auth_members m
JOIN pg_roles r ON r.oid = m.roleid
JOIN pg_roles u ON u.oid = m.member
WHERE u.rolname = 'comprobify_app' AND r.rolname = 'comprobify_system';
```

On DigitalOcean the two users and the database can be created in the panel instead. Then the database and its `public` schema belong to `doadmin`, so hand them over, as `doadmin` on that database:

```sql
ALTER DATABASE comprobify_<env>_db OWNER TO comprobify_owner;
ALTER SCHEMA public OWNER TO comprobify_owner;
REVOKE ALL ON DATABASE comprobify_<env>_db FROM PUBLIC;
GRANT CONNECT ON DATABASE comprobify_<env>_db TO comprobify_app;
```

Panel users are never superusers and have no `BYPASSRLS`. `doadmin` can't change those two attributes, so check them instead of setting them: `SELECT rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname IN ('comprobify_owner', 'comprobify_app', 'comprobify_system')` should show `f` throughout. If it doesn't, `ALTER ROLE … NOCREATEDB NOCREATEROLE` fixes the last two.

The migrations grant the app role its rights, and the system role the same ones. The boot guard refuses to start if the system role is missing, inherited, unreachable or has rights the app lacks.

**TLS.** node-postgres treats `sslmode=require` as `verify-full`, and DigitalOcean signs the cluster's certificate with its own CA, so a URL without that CA fails with "self-signed certificate in certificate chain". The URLs name the CA the deploy writes (`DATABASE_CA_CERT`): `?sslmode=verify-full&sslrootcert=/etc/comprobify/db-ca.crt`. The server is then checked fully, its certificate and its name, on the private network too. The droplet must be in the cluster's trusted sources, or the connection times out instead (`ETIMEDOUT` on the private address).

## Super admins

The flag that opens the platform area is never set from the app (ADR-010). The operator sets it with the owner role, for an account that already exists:

```bash
pnpm super-admin <email>             # locally, from .env
pnpm super-admin <email> --revoke
# in the image: cd /app/apps/worker && node --import tsx src/super-admin.ts <email>
```

The area also requires two-step verification, so set it up on that account before going to `/admin`.

## Environment

`.env.example` lists every variable. An empty value counts as unset.

| Variable | Process | Notes |
|---|---|---|
| `APP_ENV` | all | `local`, `staging` or `production` |
| `LOG_LEVEL` | all | Default `info` |
| `LOG_FORMAT` | all | `json` (default) or `pretty`. The image only supports `json`. |
| `BETTERSTACK_SOURCE_TOKEN`, `BETTERSTACK_INGESTING_HOST` | all | Optional, both or neither. Ships logs to Better Stack: the source's token and its ingesting host, both from the source's Configure page. Better Stack has no default address, so a token alone would stop logging; web, worker and migrate refuse to start with one without the other. |
| `SENTRY_DSN` | all | Optional. Errors from the web server, the browser and the worker; no tracing. The browser reads it at runtime (ADR-008). |
| `DATABASE_URL` | web, worker | `comprobify_app` |
| `MIGRATION_DATABASE_URL` | migrate | `comprobify_owner` |
| `WEB_DATABASE_CONNECTIONS`, `WORKER_DATABASE_CONNECTIONS` | web, worker | What each may hold of the cluster's connections, pg-boss's included: `8` and `9` by default, which with 5 spare fit the smallest cluster's 22. Raise them with a larger cluster, keeping the sum 5 under its limit (ADR-054). |
| `APP_URL` | web, worker | Public URL. Email links point here, the worker's billing emails too. |
| `LANDING_URL` | web | The public pages' own address when they live apart from the app (`https://comprobify.com` beside `APP_URL=https://app.comprobify.com`). Unset, one host serves both (ADR-048). |
| `API_URL` | web | The public API's own address (`https://api.comprobify.com`): that host answers only `/v1`, and no other host does. Unset, `/v1` answers on the one host (ADR-071). The name must also be in the environment's `hostnames` in `terraform.tfvars`, for its DNS record and Caddy. |
| `CERT_ENCRYPTION_KEY` | web, worker | 64 hex characters (`openssl rand -hex 32`). Encrypts each company's stored certificate private key; never signs anything itself. The worker decrypts a company's key with it to sign that company's re-issues; losing it makes every stored key unusable, so back it up with the database credentials. Rotated with `docs/guides/certificate-key-rotation.md` (ADR-052). |
| `CERT_ENCRYPTION_KEY_PREVIOUS` | web, worker | Only during a rotation: the key being replaced, still read, never written. Removed once `rotate-cert-key` has re-encrypted everything (ADR-052). |
| `SIGN_UP_OPEN` | web | Whether anyone may create an account and see the prices. Required in production; unset elsewhere means open. `false` hides the pricing page and every sign-up link and core refuses a sign-up; invitations still work (ADR-059). |
| `AGREEMENTS_ENABLED` | web | `false` until the owner approves the legal texts (`docs/legal/review-notes.md`). When `true`, go-live requires acceptance. |
| `SUPPORT_PHONE` | web | Optional. A WhatsApp number with country code, shown with `SUPPORT_EMAIL` on the public support page. |
| `OPERATOR_NAME`, `OPERATOR_RUC`, `OPERATOR_ADDRESS`, `SUPPORT_EMAIL` | web | The operator named in the legal texts. Required when `AGREEMENTS_ENABLED` is `true`. With all four set, the published privacy policy and terms are public at `/privacy` and `/terms` (ADR-076). `OPERATOR_RUC` is also printed on every document as "RUC Proveedor" (Anexo 26, ADR-013), so it is required in production whether or not agreements are on. |
| `CONSUMER_FINAL_MAX_AMOUNT` | web | The most a consumidor final invoice may total, `50.00` by default (FR-DOC-9). |
| `PAYPHONE_TOKEN`, `PAYPHONE_STORE_ID` | web, worker | Card payments through Payphone (ADR-033): both or neither. Unset, card payments are refused and transfers carry on. Leave them unset in a restored copy of real data. The token reaches the payer's browser (Payphone's widget needs it), so it is rotatable, not secret from a company. |
| `BANK_TRANSFER_BANK_NAME`, `BANK_TRANSFER_ACCOUNT_TYPE`, `BANK_TRANSFER_ACCOUNT_NUMBER`, `BANK_TRANSFER_ACCOUNT_HOLDER`, `BANK_TRANSFER_IDENTIFICATION` | web | The operator's account companies transfer to, shown with each payment: all five or none. Unset, the page asks the company to contact support for them. |
| `PAYPHONE_API_URL` | web, worker | Payphone's API, `https://paymentbox.payphonetodoesposible.com` by default |
| `PAYPHONE_CONFIRM_TIMEOUT_MS` | web, worker | The confirm call's limit, `10000` by default; it holds the attempt's lock |
| `AUTH_SECRET` | web | At least 32 characters. Signs session cookies and tokens, and encrypts each account's two-step secret and backup codes: rotate it only with `AUTH_SECRET_PREVIOUS` as in [docs/guides/auth-secret-rotation.md](guides/auth-secret-rotation.md), which keeps two-step working and signs everyone out once. Keep a copy outside GitHub. |
| `AUTH_SECRET_PREVIOUS` | web | Only during a rotation: the secret being replaced, still read, never written. Removed once `rotate-auth-secret` has re-encrypted everything (ADR-082). |
| `MAILGUN_API_KEY`, `MAILGUN_DOMAIN` | worker | Required outside `local`. Locally, emails are logged instead. |
| `MAILGUN_REGION` | worker | `us` (default) or `eu` |
| `MAILGUN_WEBHOOK_SIGNING_KEY` | web | Mailgun's HTTP webhook signing key (Sending → Webhooks), which signs the delivery events posted to `/api/webhooks/mailgun` (ADR-066). Unset, that route answers 404 and the email log shows no delivery. Leave it unset in a restored copy of real data |
| `EMAIL_PROVIDER` | worker | `mailgun` sends, `log` writes each email to the log (local only), `none` sends nothing. Unset: `mailgun` with the keys, `log` locally without them (ADR-015) |
| `EMAIL_FROM_DOCUMENTS` | worker | The address buyers' copies come from, as "`<company>` via Comprobify", also on `MAILGUN_DOMAIN`. Unset: `EMAIL_FROM` |
| `WEBHOOKS_DISABLED` | worker | `true` stops every webhook delivery: they wait in the queue, and go when it is `false` again. Set on a restored copy of real data, whose endpoints are real companies' (ADR-069) |
| `EMAIL_REDIRECT_TO` | worker | Every email to this address instead, marked with who it was for: for a copy of real data or a demo. Refused in production. Staging also marks every email as a test |
| `EMAIL_FROM` | worker | Sender address, on `MAILGUN_DOMAIN`: the worker refuses any other when it sends through Mailgun. Default `Comprobify <no-reply@mg.comprobify.com>` |
| `SRI_MOCK_MODE` | web, worker | Answers like SRI without calling it (ADR-014); the app then says **Simulador del SRI** where it would say **SRI Pruebas**. Refused when `APP_ENV=production`; forced on in the local stack and CI |
| `SRI_TEST_URL`, `SRI_PRODUCTION_URL` | web, worker | Base URLs of SRI's services; unset means SRI's own |
| `SRI_TIMEOUT_MS` | web, worker | Per request, `20000` by default |
| `TEST_DATABASE_URL`, `TEST_MIGRATION_DATABASE_URL` | tests only | Database name must end in `_test` |
| `E2E_DATABASE_URL`, `E2E_MIGRATION_DATABASE_URL` | E2E tests only | Database name must end in `_e2e`; defaults to the local one |

## Health

`GET /health` returns `{"status":"ok"}` when the database answers and the job queue exists, and 503 with `{"status":"unavailable"}` otherwise. It never includes details.
