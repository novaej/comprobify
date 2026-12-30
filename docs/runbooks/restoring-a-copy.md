# Restoring a production copy safely

## When

Any time production's data runs anywhere but production: the quarterly restore drill on staging, a copy to reproduce a company's problem, a demo. Restoring production itself, after data loss, is a different procedure: [Restoring production](../guides/backups-and-restore.md#restoring-production).

For a copy on your own computer, `pnpm db:copy-production` does all of this, and says when a copy is worth making: [A copy of production on your computer](../guides/production-copy-locally.md). For one on staging, to find a problem: [Data on staging](../guides/staging-data.md#c-a-fork-of-production).

## What's at stake

A copy holds real companies, their buyers' emails, their signatures and their payment history. The system around it doesn't know it's a copy: its schedules still run, renewals still open, documents still want to reach SRI. Without the settings below, a copy can email real buyers, charge real cards, call companies' own systems through their webhooks, or send a real company's invoices to SRI (CLAUDE.md mistake 13).

## What to do

1. **Before the copy's first start**, its `RUNTIME_ENV` has all five:

   | Setting | So that |
   |---|---|
   | `APP_ENV=staging` | SRI's ambiente is always test (FR-ONB-6). Never `production` |
   | `EMAIL_REDIRECT_TO=<your address>`, or `EMAIL_PROVIDER=none` | Every email comes to you, marked `[REDIRIGIDO]`, or none is sent |
   | `PAYPHONE_TOKEN` and `PAYPHONE_STORE_ID` unset | No card can be charged |
   | `WEBHOOKS_DISABLED=true` | No company's webhook endpoint is called |
   | `SRI_MOCK_MODE=true` | No company's certificate reaches SRI, not even its test service |

2. **Restore it** by forking the cluster, as in [the restore drill](../guides/backups-and-restore.md#the-restore-drill-every-quarter), and point the copy's database URLs at the fork.
3. **Check before you use it**: the yellow environment banner shows, and the first email the worker sends arrives at your address with `[REDIRIGIDO]`.
4. **When you're done**, point the environment back or tear it down, and delete the fork. A copy left running keeps real personal data on a second server.

## Escalate when

An email reached a real buyer or member, or a request reached SRI, Payphone or a company's webhook from the copy: stop the copy's worker at once (`docker compose stop worker` on its droplet), then work out what was sent, and tell the affected companies.
