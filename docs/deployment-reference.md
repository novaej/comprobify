# Deployment reference

Every GitHub secret and variable, and every `RUNTIME_ENV` line, by where it is set. Names only: the values live in GitHub and in the owner's own copy, never in this repo. How to create each one is in [deployment.md](deployment.md).

## Repository

Settings → Secrets and variables → Actions.

| Name | Kind | Value |
|---|---|---|
| `TERRAFORM_SPACES_ACCESS_KEY_ID` | secret | Spaces key for the Terraform state bucket (`comprobify-terraform-state`) |
| `TERRAFORM_SPACES_SECRET_ACCESS_KEY` | secret | Its secret |
| `DOCS_CLOUDFLARE_API_TOKEN` | secret | Cloudflare token, **Cloudflare Pages: Edit**, for the docs site (ADR-051) |
| `DOCS_CLOUDFLARE_ACCOUNT_ID` | secret | The Cloudflare account id |
| `STAGING_INFRA_ENABLED` | variable | `true` while staging is up; `false` turns off its Terraform and deploys |
| `PRODUCTION_INFRA_ENABLED` | variable | `true` once production is brought up |

`secrets.GITHUB_TOKEN` in the workflows is made by GitHub for each run and isn't set anywhere: the deploy uses it to publish and pull the image from GitHub's container registry (GHCR).

## Environments

Settings → Environments. Each environment has three: `<env>-plan`, `<env>-infra` and `<env>`.

| Environment | Reviewer | Branches and tags | Secrets | Variables |
|---|---|---|---|---|
| `staging-plan` | none | any | `DO_TOKEN` (**Read Only**), `CLOUDFLARE_TOKEN` (**Zone → DNS: Read** on `comprobify.com`) | `INFRA_SSH_PUBLIC_KEY` |
| `staging-infra` | owner | any | `DO_TOKEN` (full access), `CLOUDFLARE_TOKEN` (**DNS: Edit** on `comprobify.com`) | none |
| `staging` | none | `main` | `DROPLET_IP`, `INFRA_SSH_PRIVATE_KEY`, `DATABASE_CA_CERT`, `RUNTIME_ENV` | none |
| `production-plan` | none | any | `DO_TOKEN` (**Read Only**), `CLOUDFLARE_TOKEN` (**Zone → DNS: Read**) | `INFRA_SSH_PUBLIC_KEY` |
| `production-infra` | owner | any | `DO_TOKEN` (full access), `CLOUDFLARE_TOKEN` (**DNS: Edit**) | none |
| `production` | owner | tags `v*` | `DROPLET_IP`, `INFRA_SSH_PRIVATE_KEY`, `DATABASE_CA_CERT`, `RUNTIME_ENV` | none |

| Secret or variable | Value |
|---|---|
| `INFRA_SSH_PUBLIC_KEY` | The `.pub` line of `~/.ssh/comprobify_<env>`, one key per environment |
| `INFRA_SSH_PRIVATE_KEY` | That key's private file |
| `DROPLET_IP` | Terraform's `reserved_ip` output |
| `DATABASE_CA_CERT` | The cluster's `ca-certificate.crt` |
| `RUNTIME_ENV` | The app's `.env`, one `NAME=value` a line: the table below |

### The Terraform tokens

Four tokens per environment, one per Environment and provider. Name each after where it goes (`comprobify-staging-plan`, `comprobify-staging-infra`), so a leaked one is easy to find and revoke. Each token is pasted once into its Environment and kept nowhere else; when one expires or leaks, make a new one and revoke the old.

**DigitalOcean** (API → Tokens → Generate New Token):
- `<env>-plan`: scope **Read Only**.
- `<env>-infra`: scope **Custom Scopes**, with what Terraform manages (`infra/terraform/modules/droplet`):
  - `droplet`, `reserved_ip`, `firewall`, `ssh_key`: all of create, read, update, delete;
  - `project`: read and update (it puts the droplet and IP in the environment's Project);
  - whatever the panel adds on its own as needed by these (such as `actions`, `regions`, `sizes`, `image`, `vpc`, read).

  If an apply fails with `403` and a scope's name, add that scope to the token. **Full Access** also works, at the cost of a token that can touch everything in the account.
- Expiry: one year, with a reminder to renew. An expired token fails the plan or apply with `401`.

**Cloudflare** (My Profile → API Tokens → Create Token → Create Custom Token):
- `<env>-plan`: permission **Zone → DNS → Read**.
- `<env>-infra`: permission **Zone → DNS → Edit**. Terraform creates the hostnames' `A` records (`manage_dns`).
- Both: Zone Resources **Include → Specific zone → `comprobify.com`**. No IP filter: GitHub's runners change address.

**Check** after setting them:
```bash
gh workflow run infrastructure.yml -f environment=<env> -f action=plan
```
The plan job runs with `<env>-plan`'s tokens and should end in "No changes" on an environment that is up. The `-infra` tokens are used only by an apply; the next real change is their test.

## `RUNTIME_ENV`

What each environment's `RUNTIME_ENV` holds. Each variable is explained in [deployment.md, Environment](deployment.md#environment). "—" means leave it out: the default in brackets is what applies.

| Variable | Accepts | Staging | Production |
|---|---|---|---|
| `APP_ENV` | `local`, `staging`, `production` | `staging` | `production` |
| `APP_URL` | URL | `https://app-staging.comprobify.com` | `https://app.comprobify.com` |
| `LANDING_URL` | URL | `https://staging.comprobify.com` | `https://comprobify.com` |
| `API_URL` | URL | — (unset: `/v1` on the app host) | `https://api.comprobify.com`, once the name is in `hostnames` (ADR-071) |
| `DATABASE_URL` | `postgresql://` URL | `comprobify_app` on `comprobify_staging_db`, private host, `?sslmode=verify-full&sslrootcert=/etc/comprobify/db-ca.crt` | the same on `comprobify_production_db` |
| `MIGRATION_DATABASE_URL` | `postgresql://` URL | `comprobify_owner`, same host and suffix | the same |
| `AUTH_SECRET` | 32 characters or more (`openssl rand -base64 48`) | its own | its own, never shared with staging |
| `AUTH_SECRET_PREVIOUS` | 32 characters or more | — (none); set only during a rotation | — (none); set only during a rotation |
| `CERT_ENCRYPTION_KEY` | 64 hex characters (`openssl rand -hex 32`) | its own | its own, never shared with staging |
| `MAILGUN_API_KEY`, `MAILGUN_DOMAIN` | text | set | set |
| `EMAIL_FROM` | `Name <address>` | set, an address on `MAILGUN_DOMAIN` | the same |
| `OPERATOR_RUC` | a 13-digit RUC | set | **required** |
| `SRI_MOCK_MODE` | `true`, `false` | `true` | — (`false`; `true` is refused) |
| `EMAIL_PROVIDER` | `mailgun`, `log` (local only), `none` | — (`mailgun`, from the keys); `none` during a load test | — (`mailgun`) |
| `EMAIL_FROM_DOCUMENTS` | an address | — (`EMAIL_FROM`'s address) | — (`EMAIL_FROM`'s address), or its own |
| `EMAIL_REDIRECT_TO` | an address | — (none); an address for a copy of real data | — (refused) |
| `WEBHOOKS_DISABLED` | `true`, `false` | — (`false`); `true` for a copy of real data | — (`false`) |
| `MAILGUN_REGION` | `us`, `eu` | — (`us`) | — (`us`) |
| `MAILGUN_WEBHOOK_SIGNING_KEY` | Mailgun's HTTP webhook signing key | optional | set, with the webhooks registered (ADR-066) |
| `LOG_LEVEL` | `fatal`, `error`, `warn`, `info`, `debug`, `trace` | — (`info`); `debug` while investigating | — (`info`) |
| `LOG_FORMAT` | `json`, `pretty` (local only: the image has no `pino-pretty`) | — (the droplet's Compose file sets `json`) | — (the same) |
| `BETTERSTACK_SOURCE_TOKEN`, `BETTERSTACK_INGESTING_HOST` | text, both or neither | optional | its own source's token and ingesting host |
| `SENTRY_DSN` | URL | optional | its own project |
| `SENTRY_RELEASE` | a commit | — (set by the image build, never by hand) | the same: Sentry shows each error's release, the commit it ran |
| `WEB_DATABASE_CONNECTIONS` | 3 to 200 | — (8) | — (8); raised with a larger cluster (ADR-054) |
| `WORKER_DATABASE_CONNECTIONS` | 4 to 200 | — (9) | — (9); raised with a larger cluster (ADR-054) |
| `CERT_ENCRYPTION_KEY_PREVIOUS` | 64 hex characters | — (none); set only during a rotation | — (none); set only during a rotation |
| `SIGN_UP_OPEN` | `true`, `false` | — (open) | **required**: `false` until launch, then `true` (ADR-059) |
| `AGREEMENTS_ENABLED` | `true`, `false` | — (`false`) until the texts are approved | the same |
| `OPERATOR_NAME`, `OPERATOR_ADDRESS` | text | set | set; required with agreements on |
| `SUPPORT_EMAIL` | an address | set | set; required with agreements on |
| `SUPPORT_PHONE` | a phone number, like `+593 99 123 4567` | optional | optional |
| `CONSUMER_FINAL_MAX_AMOUNT` | an amount, like `50.00` | — (`50.00`) | — (`50.00`), unless SRI changes it |
| `SRI_TEST_URL`, `SRI_PRODUCTION_URL` | URL | — (SRI's own) | — (SRI's own) |
| `SRI_TIMEOUT_MS` | 1000 to 120000 | — (`20000`) | — (`20000`) |
| `PAYPHONE_TOKEN`, `PAYPHONE_STORE_ID` | text, both or neither | Payphone's test credentials, or — (cards refused) | production credentials |
| `PAYPHONE_API_URL` | URL | — (Payphone's) | — (Payphone's) |
| `PAYPHONE_CONFIRM_TIMEOUT_MS` | 1000 to 30000 | — (`10000`) | — (`10000`) |
| `BANK_TRANSFER_*` (five) | text, all five or none | optional | the operator's account |

Never in `RUNTIME_ENV`; set in the shell for one command, as their guides say:
- `PERF_WEB_URL`: the load test's target, `http://web:3000` by default (`docs/guides/load-test.md`).
- `TEST_*`, `E2E_*`: tests only.

## Set by Terraform, not GitHub

In `infra/terraform/environments/<env>/terraform.tfvars`, committed: the region, droplet size, deploy user, DigitalOcean project, Cloudflare zone, hostnames and the containers' memory and CPU. The deploy reads them from there.
