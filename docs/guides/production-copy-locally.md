# A copy of production on your computer

`pnpm db:copy-production` replaces your local database with a copy of production, to find a problem that only its exact data shows. The reasons behind it are in [ADR-085](../adr/085-a-production-copy-locally.md).

A copy holds real companies' clients and invoices, so it's the last step:

1. **Look in production.** The company's activity log, **Administración → Respuestas del SRI**, **Trabajos**, Sentry and Better Stack ([runbooks](../runbooks/README.md#reaching-things)).
2. **Reproduce it with [the demo data](demo-data.md).** `pnpm db:seed`, then the same steps.
3. **Only then, make a copy**, and delete it when the problem is solved.

It doesn't replace [the restore drill](backups-and-restore.md#the-restore-drill-every-quarter), which proves DigitalOcean's backups work.

## Before

1. In `.env`:
   - `EMAIL_PROVIDER=log`: emails are written to the worker's log, links included (`none` drops them);
   - `WEBHOOKS_DISABLED=true`;
   - `SRI_MOCK_MODE=true`;
   - `PAYPHONE_TOKEN` empty, or a sandbox one.

   The command refuses to run without the first three, and only warns about Payphone. **Keep them for as long as the copy is there.**
2. In DigitalOcean, the production cluster → **Settings → Trusted sources**: add your computer's IP.
3. Have the cluster's host and `doadmin`'s password at hand (**Connection details**, public network).
4. Don't run it during a deploy: reading the tables can hold up a migration.
5. Turn on disk encryption on your computer (FileVault).

## Run it

```bash
pnpm db:copy-production
```

It asks for the host, the password (not shown), and for `local` to confirm. Then it:

1. copies production into a database of its own, with no file left on disk;
2. deletes the copied sessions, one-time tokens and queued jobs, and turns two-step off;
3. applies the migrations your branch has and production doesn't;
4. replaces `comprobify_local` with it.

If any step fails, your local database stays as it was.

**From a fork** instead of production: `COPY_SOURCE_URL='postgresql://doadmin@<host>:25060/comprobify_production_db?sslmode=require' pnpm db:copy-production`.

## In the copy

- Sign in with your production password. The platform area asks you to set up two-step again.
- Certificates and webhook secrets don't open, since production's key isn't here. To issue, upload a test signature in **Empresa** (`pnpm test-certificate <ruc>`).

## After

- Remove your IP from the cluster's **Trusted sources**.
- Delete the copy: `pnpm db:seed`, or `pnpm db:reset local` for an empty database. `db:seed` would keep your account from the copy, with its production password.
