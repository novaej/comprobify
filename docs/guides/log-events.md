# Log events

Every log line has an `event`: one of the names below, and no other. The list lives in code (`LOG_EVENTS` in `packages/config/src/log-events.ts`), where the logger's type accepts only these names, so a misspelt event fails the typecheck instead of quietly becoming one that no search or alert matches. A test holds this table to the same names and levels (ADR-061).

Search them in Better Stack by the `event` field. Each line also carries the allow-listed fields that apply: `tenantId`, `jobId`, `accessKey`, `reason`, `durationMs`, for a request to the public API `route` and `apiKeyId`, and for a call to an outside service `operation`, `outcome`, `httpStatus` and `host` (ADR-060). Times are Ecuador time.

## Following one action

Every line written inside a job carries the job's ids, added by the log context without any code passing them (ADR-062):

- `traceId`: the action the work started from. A web request's id when a request queued it, the same id for every job those jobs queue in turn, or a scheduled job's own id.
- `jobId` and `queue`: the job that wrote the line.
- `tenantId`: the company, when the job is for one.

To see everything one action caused, such as issuing an invoice, search its `traceId`. You'll find the send to SRI, the authorization, the buyer's email, and each call each made. The request's id is the `x-request-id` header of its response, and Sentry tags the web's errors with it as `request_id` and the worker's as `trace_id`.

## Adding one

Add the name to `LOG_EVENTS` with its levels and when it is written, and a row here, in the same change. The name is `<area>.<what happened>`, in the past tense or as a noun (`documents.reissued`, `sri.call`). A call to an outside service is one `<service>.call` line from its client.

## The events

| Event | Level | Logged when |
|---|---|---|
| `web.started` | `info` | The web process is up and its database checked. |
| `web.health_failed` | `error` | `/health` could not reach the database or the job queue. |
| `worker.started` | `info` | The worker is up with its handlers registered. |
| `worker.stopped` | `info` | The worker stopped, at a deploy or shutdown. |
| `db.migrated` | `info` | The migrate step applied the migrations. |
| `db.pool_error` | `error` | An idle database connection failed and was dropped. |
| `db.system_context` | `debug` | A query ran in system context, with its reason (ADR-060). |
| `catalog.synced` | `info` | The migrate step added feature keys or modules to the plan catalog. |
| `prices.seeded` | `info` | The migrate step gave placeholder prices to what had none. |
| `plans.defaulted` | `info` | The migrate step put companies without a plan on Gratis. |
| `email_templates.seeded` | `info` | The migrate step stored email templates that were missing. |
| `agreements.drafted` | `info` | The migrate step wrote a changed legal text as the draft of its next version, for the super admin to publish (ADR-076). |
| `jobs.reindexed` | `info` | The migrate step rebuilt a bloated pg-boss index. |
| `jobs.reindex_failed` | `warn` | A pg-boss index could not be rebuilt; the next deploy tries again. |
| `api.request` | `info`, `error` | A request to `/v1`: its route pattern, status, duration, company and key; `error` with the cause when it failed on our side. |
| `mcp.call` | `info`, `error` | An assistant's tool call: the tool as `operation`, its outcome, duration, company and user, never its arguments or result; `error` with the cause when it failed on our side. |
| `webhook.delivery` | `info`, `warn` | Each try to send an event to a company’s endpoint: how it ended, the HTTP status, duration, host and company, never the path, query or body; `warn` when it failed. |
| `webhooks.disabled` | `warn` | The worker started with `WEBHOOKS_DISABLED`: nothing is sent, and deliveries wait in the queue. |
| `webhook.endpoint_disabled` | `warn` | An endpoint switched off after three days of failed deliveries; its company is told. |
| `jobs.heartbeat` | `info` | Every 5 minutes while the worker runs: no line for a while means the worker is down. |
| `jobs.failed` | `error` | A job threw; pg-boss retries it if it has tries left. |
| `jobs.error` | `error` | The job queue itself reported an error. |
| `jobs.warning` | `warn` | The job queue warned, such as a slow query or bloat. |
| `sri.call` | `info`, `warn` | Each call to SRI; `warn` when SRI gave no usable answer. |
| `sri.mock` | `warn` | The worker started with the mock SRI: nothing goes to SRI. |
| `payphone.call` | `info`, `warn` | Each confirm sent to Payphone; `warn` with no answer or a 5xx. |
| `email.call` | `info`, `warn` | Each email handed to the provider; `warn` when it failed. |
| `email.sent` | `info` | A platform email (sign-up, reset, notice) was handed over, with its template. |
| `email.logged` | `info` | Local only: the email written to the log instead of sent. |
| `email.off` | `warn` | The worker started with email off: nothing is sent. |
| `email.redirected` | `warn` | The worker started sending every email to one test address. |
| `email.log_failed` | `warn` | A company’s email went to the provider but its email log row was not written. |
| `email.webhook` | `info`, `warn` | Each event Mailgun posts: applied to an email, or ignored; `warn` when its signature or shape is refused. |
| `documents.sequential_taken` | `error` | SRI says the document’s number is already registered (code 45). |
| `documents.authorization_overdue` | `warn` | Every 15 minutes, a company has documents with no SRI answer 24 hours after reception. |
| `documents.reissued` | `info` | A document was re-issued with today’s date. |
| `documents.reissue_date_changed` | `warn` | A re-issue was skipped: the confirmed date is no longer today. |
| `documents.reissue_skipped_month` | `warn` | A re-issue was skipped: it would move the document into another month. |
| `documents.emailed` | `info` | The buyer’s copy was sent. |
| `documents.email_skipped` | `info` | The buyer’s copy was not sent: email is off. |
| `retention.sri_raw_cleared` | `info` | At 03:30, when it cleared SRI’s raw answers past their retention. |
| `retention.notifications_pruned` | `info` | At 03:30, when it deleted in-app notifications past their retention. |
| `retention.audit_pruned` | `info` | At 03:30, when it deleted activity past its category’s retention. |
| `retention.email_log_pruned` | `info` | At 03:30, when it cleared email bodies or deleted email log rows past their retention. |
| `retention.api_usage_pruned` | `info` | At 03:30, when it deleted API keys’ daily request counts past their retention. |
| `retention.api_idempotency_pruned` | `info` | At 03:30, when it deleted the API’s stored answers past their 24 hours. |
| `retention.webhooks_pruned` | `info` | At 03:30, when it deleted webhook events, their deliveries and tries past their 30 days. |
| `retention.assistant_confirmations_pruned` | `info` | At 03:30, when it deleted assistants' previews and confirmations past their 30 days. |
| `bulk.item_failed` | `info` | One invoice of a batch was refused, with the reason’s code. |
| `bulk.batch_completed` | `info` | A batch finished every item. |
| `bulk.items_requeued` | `warn` | Batch items that lost their job were queued again. |
| `purchasing.emailed` | `info` | A purchase order was emailed to its provider. |
| `purchasing.email_skipped` | `info` | A purchase order was not emailed: email is off. |
| `inventory.verified` | `info` | At 02:45, the stock check ran, with how many levels drifted. |
| `inventory.drift` | `error` | A stock level differs from the sum of its ledger. |
| `billing.daily` | `info` | At 06:00, the billing day ran, with what it did. |
| `billing.daily_failed` | `error` | The billing day failed for one company; the others went on. |
| `billing.reprice_failed` | `error` | Re-pricing an open payment for a new IVA rate failed. |
| `payphone.unreachable` | `warn` | A card return could not confirm with Payphone; the sweep asks again. |
| `payphone.reconciled` | `info` | The card sweep, every 5 minutes, settled or applied something. |
| `payphone.reconcile_failed` | `error` | The card sweep could not settle one attempt. |
| `payphone.apply_failed` | `error` | An approved card charge could not be applied to its payment. |
| `payphone.amount_mismatch` | `error` | Payphone confirmed a different amount than was charged. |
| `payphone.duplicate` | `error` | A second approved charge for a paid payment: refund it by hand. |
| `payphone.id_lost` | `error` | Payphone’s transaction id could not be kept on its attempt. |
| `identity.rate_limited` | `warn` | A rate limit refused an attempt, with the kind of limit (ADR-060). |
| `identity.pruned` | `info` | At 03:15, the prune of expired sessions, tokens and rate-limit hits. |
| `notifications.certificates_watched` | `info` | At 07:00, the certificate watch told members of expiring certificates. |
| `notifications.quota_watched` | `info` | The quota watch, every 15 minutes, told members their quota runs low. |

## Alerts

Production's Better Stack source has four alerts, set up on 2026-12-19, each on a bar chart of its own. Each runs every 5 minutes on the last 10, and emails the team.

| Alert | Fires when | Why |
|---|---|---|
| **Worker heartbeat stopped** | No `jobs.heartbeat` in 10 minutes | The worker is down: nothing is sent to SRI, emailed or billed ([runbook](../runbooks/failed-jobs.md)) |
| **Something needs attention** | Any line of the events below, one incident per event | Each needs a person |
| **SRI unreachable** | 3 or more `sri.call` with `outcome` `UNREACHABLE` | SRI is down or unreachable ([runbook](../runbooks/sri-outage.md)) |
| **Sign-in attempts refused** | 20 or more `identity.rate_limited` | Someone may be guessing passwords |

What **Something needs attention** watches, and where to go when it fires:

| Means | Event | Runbook |
| --- | --- | --- |
| A job threw | `jobs.failed` | [Failed jobs](../runbooks/failed-jobs.md) |
| Documents stuck at SRI | `documents.authorization_overdue` | [Overdue authorizations](../runbooks/overdue-authorizations.md) |
| Stock differs from its ledger | `inventory.drift` | [Stock drift](../runbooks/stock-drift.md) |
| A company's billing day failed | `billing.daily_failed` |  |
| Card money needs a person | `payphone.duplicate`, `payphone.amount_mismatch`, `payphone.apply_failed` | [Payphone](../runbooks/payphone-paid-nothing-happened.md) |
| The database is unreachable | `web.health_failed`, `db.pool_error` |  |
| Mailgun refused an email | `email.call` with `outcome` `FAILED` |  |

A new event that needs a person goes in that alert's list, in the same change that adds it.

### How they're built

Better Stack alerts on charts, and its charts read the source's metrics table: counts of log lines, not the lines themselves. That table has no `raw` and sees only the fields given a label, so the source has two, made once under Sources → the production source → Configure → Labels:

| SQL expression | Label |
|---|---|
| `JSONExtract(raw, 'event', 'Nullable(String)')` | `event` |
| `JSONExtract(raw, 'outcome', 'Nullable(String)')` | `outcome` |

A label is per field, not per event: each chart picks its events in its query, read with `label('<field>')`. A label sees only lines that arrive after it is made. `count(*)` is refused there; the table holds counts, which `sum(logs_count)` adds up.

The charts, in SQL mode. Bar charts, because a line chart draws over a gap:

```sql
-- Worker heartbeat; SRI unreachable and Sign-in attempts refused are the same with their own filter:
--   label('event') = 'sri.call' AND label('outcome') = 'UNREACHABLE'
--   label('event') = 'identity.rate_limited'
SELECT {{time}} AS time, sum(logs_count) AS value
FROM {{source}}
WHERE dt BETWEEN {{start_time}} AND {{end_time}}
  AND label('event') = 'jobs.heartbeat'
GROUP BY time

-- Something needs attention: one series per event
SELECT {{time}} AS time, label('event') AS series, sum(logs_count) AS value
FROM {{source}}
WHERE dt BETWEEN {{start_time}} AND {{end_time}}
  AND (
    label('event') IN ('jobs.failed', 'documents.authorization_overdue', 'inventory.drift',
                       'billing.daily_failed', 'payphone.duplicate', 'payphone.amount_mismatch',
                       'payphone.apply_failed', 'web.health_failed', 'db.pool_error')
    OR (label('event') = 'email.call' AND label('outcome') = 'FAILED')
  )
GROUP BY time, series
```

The alerts, from each chart's Alerts tab, Threshold on any series:

| Alert | Condition | Incidents | If data is missing |
|---|---|---|---|
| Worker heartbeat stopped | is lower than 1 | single | **start an incident** |
| Something needs attention | is higher than 0 | per series | don't start one |
| SRI unreachable | is higher than 2 | single | don't start one |
| Sign-in attempts refused | is higher than 19 | single | don't start one |

The heartbeat is the odd one: a stopped worker writes nothing, so its query returns no rows rather than a 0, and only the missing-data setting fires. Ten minutes holds two heartbeats, so the one a deploy may skip pages no one. For the others, no lines is the good case.

To test an alert, make it fire on what's there: the heartbeat with **is lower than 100**, the others with **if data is missing: start an incident**. Wait for the email, then set it back and resolve the incident.
