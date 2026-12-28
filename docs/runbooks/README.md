# Runbooks

What to do when something goes wrong in production, for the operator. Each runbook has the same shape: what you see, what's happening, what to do, and when to stop and escalate.

| Runbook | When |
|---|---|
| [SRI is down](sri-outage.md) | Many documents **Sin enviar**, or SRI's answers time out |
| [Overdue authorizations](overdue-authorizations.md) | Documents **Recibido por el SRI** for more than 24 hours |
| [Failed jobs](failed-jobs.md) | **Trabajos** shows failed jobs, or a scheduled job stopped running |
| [Payment review](payment-review.md) | A company reported a transfer |
| [Payphone: "I paid but nothing happened"](payphone-paid-nothing-happened.md) | A company says a card payment went through but its plan didn't change |
| [Certificate expiry](certificate-expiry.md) | A company's electronic signature is about to expire or has expired |
| [Stock drift](stock-drift.md) | The nightly check logs `inventory.drift` |
| [Restoring a production copy safely](restoring-a-copy.md) | Running real data anywhere but production |

## Reaching things

These steps come up in several runbooks.

**The admin area.** `https://app.comprobify.com/es/admin`, as a super admin with two-step verification. The pages named below are in its menu: **Pagos**, **Por facturar**, **Cobros con tarjeta**, **Avisos**, **Trabajos**, **Registro**, **Respuestas del SRI**, **Empresas**.

**Errors.** Sentry gets every error from the web, the browser and the worker (`SENTRY_DSN`), with URLs cut to their path and no headers or bodies (ADR-008).

**Logs.** Better Stack, when `BETTERSTACK_SOURCE_TOKEN` and `BETTERSTACK_INGESTING_HOST` are set: search by the `event` field (named in each runbook; all of them, with the Better Stack alerts on them, in [docs/guides/log-events.md](../guides/log-events.md)). Every call to SRI, Payphone and Mailgun is a line (`sri.call`, `payphone.call`, `email.call`) with its `outcome` and `durationMs`; a refused sign-in or sign-up burst is `identity.rate_limited` (ADR-060). Routine system-context reads appear only with `LOG_LEVEL=debug`. To see everything one action caused, search its `traceId`: Sentry shows it on a worker's error as `trace_id` ([log events](../guides/log-events.md#following-one-action), ADR-062). Without it, on the droplet:

```bash
ssh -i ~/.ssh/comprobify_production cpfydeploy8p@<droplet IP>
cd /opt/comprobify
docker compose ps                         # web, worker and caddy up; migrate exited 0
docker compose logs --since 1h worker     # or web
```

Logs carry an allow-listed set of fields only: never headers, tokens or certificate data (CLAUDE.md rule 21).

**Health.** `https://app.comprobify.com/health` answers `{"status":"ok"}` when the database answers and the job queue exists. Better Stack Uptime checks it every few minutes, looking for `"status":"ok"`, and alerts the owner when it stops answering. A second monitor, `api.comprobify.com`, checks `https://api.comprobify.com/health` the same way, for the API host's DNS and Caddy.

**Disk.** A DigitalOcean alert policy emails the owner when the droplet's disk stays at 80% or more for 30 minutes. Each release leaves its image behind: a deploy prunes only untagged ones. On the droplet, `df -h /` shows the disk, `docker system df` what Docker holds, and `docker image ls` the images; remove old releases' images with `docker image rm <image>:<tag>`, never the one running (`docker compose ps`). Logs are capped by Docker's log rotation and shipped to Better Stack. The database cluster has DigitalOcean's own alerts, made with it: disk, memory and CPU over 90% for 5 minutes. Its disk grows with the data; the cluster's **Resize** adds storage (forward only: it can't shrink back).

**The database.** Only for a runbook that says so. In DigitalOcean, the production cluster → **Connection details**, user `doadmin`, database `comprobify_production_db` (not `defaultdb`, which the panel and DBeaver pick by default and which is empty). Add your own IP to the cluster's **Trusted sources** first, and remove it when you're done. Every company's rows are behind row-level security, so a session sees nothing until it says it is system work:

```sql
BEGIN;
SELECT set_config('app.rls_system', 'on', true);  -- this transaction only
-- the runbook's query
COMMIT;  -- or ROLLBACK if you only read
```

Read before you write, write inside a transaction, and never `DELETE`: the app never deletes rows (rule 12).

**Running a scheduled job now.** `pnpm run-job` refuses production: jobs there run on their schedule (`packages/core/src/jobs/registry.ts`, Quito time). **Trabajos** shows each queue's schedule and its last run.

## Escalating

A runbook's "escalate" means: stop, don't improvise a fix on production data, and open an issue on GitHub with what you saw (the event names, times, company RUC and document access keys; never tokens, passwords or certificate files). Tell the affected company what you know and when you'll write again.
