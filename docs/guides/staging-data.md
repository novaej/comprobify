# Data on staging

Staging is off most of the time. Turn it on when something needs a real server, choose its data by what you need to prove, and turn it off afterwards. For everything else, work locally with [the demo data](demo-data.md).

| You need to | Data | `SRI_MOCK_MODE` |
|---|---|---|
| Try a feature or a release on a real server | A. The demo data | `true` |
| Prove something against SRI's own test service | B. Your company, with its real signature | `false` |
| Find a problem only production's data shows, or do the restore drill | C. A fork of production | **`true`, always** |

**Staging never issues a valid document.** Ambiente is always test there, whatever the company's mode (FR-ONB-6). `SRI_MOCK_MODE` only decides who answers: our mock, or SRI's test service. The badge under the company's name says which: **Simulador del SRI** or **SRI Pruebas**.

## Turn it on

1. Turn the infrastructure on as in [Staging off and on](git-flow.md#staging-off-and-on), up to the deploy.
2. Set staging's `RUNTIME_ENV` for the option you chose, below, **before the deploy**: the worker starts with it.
3. Run **Deploy to staging**.

## A. The demo data

With `SRI_MOCK_MODE=true`, on the droplet:

```bash
cd /opt/comprobify
docker compose run --rm -e SEED_PASSWORD='<at least 10 characters>' worker \
  node --import tsx src/seed.ts --super-admin <your email>
```

It adds three companies to the database and prints their accounts. Your account becomes super admin; if it's new, it gets that password too. Running it twice is refused.

**It can't be used with SRI's test service.** The companies' RUCs are made up and we made their signatures, so SRI refuses them.

## B. SRI's test service

SRI checks that the signature comes from an accredited authority and belongs to the RUC, so this needs a real company: yours.

1. In `RUNTIME_ENV`: `SRI_MOCK_MODE=false`. Leave `EMAIL_REDIRECT_TO` on your address.
2. Sign up, and set the company up with its real RUC and `.p12`.
3. Issue from **Pruebas**. [R1 of the QA script](qa-script.md#r1--the-real-sri-test-environment) has the cases worth trying, returned and not authorized included.

Start from a database without the demo data. If it's there, the nightly sweep sends its one failed invoice again; SRI refuses it, so it's noise, not harm.

Your real signature is then stored on staging, encrypted with staging's key. Delete the database when you finish.

## C. A fork of production

**The safety settings come first**: the five in [Restoring a production copy safely](../runbooks/restoring-a-copy.md#what-to-do). `SRI_MOCK_MODE` stays `true` here even though ambiente is test: the copy brings production's queued jobs, and the worker would send real companies' signed documents to SRI.

**For the restore drill**, follow [its own steps](backups-and-restore.md#the-restore-drill-every-quarter), with production's two keys.

**To find a problem**, first look in production and try to reproduce it with the demo data. A [copy on your computer](production-copy-locally.md) is quicker, so a fork is for a problem that needs the real server:

1. In DigitalOcean, the production cluster → **Actions → Fork database cluster**, named `comprobify-production-restore`, at the moment you want. Production isn't touched.
2. Add the staging droplet and your computer's IP to the fork's **Trusted sources**.
3. Before anything runs on it, clear what belongs to production. Connect to the fork, never to production, as `comprobify_owner`, database `comprobify_production_db`:
   ```sql
   BEGIN;
   DELETE FROM pgboss.job;
   DELETE FROM sessions;
   DELETE FROM verifications;
   DELETE FROM two_factors;
   UPDATE users SET two_factor_enabled = false;
   DELETE FROM jwks;
   COMMIT;
   ```
4. In staging's `RUNTIME_ENV`, with the five settings:
   - both database URLs: the fork's private host, with production's database name and passwords;
   - `AUTH_SECRET` and `CERT_ENCRYPTION_KEY`: **staging's own**. No company's signature can be opened, which finding a problem doesn't need.
5. If the fork's CA certificate differs, update `DATABASE_CA_CERT` for staging.
6. Run **Deploy to staging**, and check that the badge says **Simulador del SRI** before anything else.
7. Sign in with your production password. The platform area asks you to set up two-step again.

## Turn it off

1. **After C:** put staging's own `RUNTIME_ENV` back, and `DATABASE_CA_CERT` if you changed it. Then delete the fork: check its name ends in `-restore` before you confirm.
2. **After B:** delete staging's database, since it holds your signature.
3. Turn the infrastructure off as in [Staging off and on](git-flow.md#staging-off-and-on).
