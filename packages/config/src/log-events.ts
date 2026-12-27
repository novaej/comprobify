// ADR-061: every log line's `event` is one of these, so a typo fails the typecheck instead of
// quietly becoming an event no search or alert matches. docs/guides/log-events.md tables them,
// and a test holds the two to the same names and levels.

type Level = 'debug' | 'info' | 'warn' | 'error';

export type LogEventInfo = {
  // The levels it is logged at: one, or two for a call that may get no answer.
  levels: readonly Level[];
  // When the line is written.
  when: string;
};

export const LOG_EVENTS = {
  // Processes and deploys
  'web.started': { levels: ['info'], when: 'The web process is up and its database checked.' },
  'web.health_failed': {
    levels: ['error'],
    when: '`/health` could not reach the database or the job queue.',
  },
  'worker.started': { levels: ['info'], when: 'The worker is up with its handlers registered.' },
  'worker.stopped': { levels: ['info'], when: 'The worker stopped, at a deploy or shutdown.' },
  'db.migrated': { levels: ['info'], when: 'The migrate step applied the migrations.' },
  'db.pool_error': {
    levels: ['error'],
    when: 'An idle database connection failed and was dropped.',
  },
  'db.system_context': {
    levels: ['debug'],
    when: 'A query ran in system context, with its reason (ADR-060).',
  },
  'catalog.synced': {
    levels: ['info'],
    when: 'The migrate step added feature keys or modules to the plan catalog.',
  },
  'prices.seeded': {
    levels: ['info'],
    when: 'The migrate step gave placeholder prices to what had none.',
  },
  'plans.defaulted': {
    levels: ['info'],
    when: 'The migrate step put companies without a plan on Gratis.',
  },
  'email_templates.seeded': {
    levels: ['info'],
    when: 'The migrate step stored email templates that were missing.',
  },
  'agreements.drafted': {
    levels: ['info'],
    when: 'The migrate step wrote a changed legal text as the draft of its next version (ADR-076).',
  },
  'jobs.reindexed': { levels: ['info'], when: 'The migrate step rebuilt a bloated pg-boss index.' },
  'jobs.reindex_failed': {
    levels: ['warn'],
    when: 'A pg-boss index could not be rebuilt; the next deploy tries again.',
  },

  // The public API (ADR-067)
  'api.request': {
    levels: ['info', 'error'],
    when: 'A request to `/v1`: its route pattern, status, duration, company and key; `error` with the cause when it failed on our side.',
  },
  // The MCP server (ADR-070, ADR-074)
  'mcp.call': {
    levels: ['info', 'error'],
    when: "An assistant's tool call: the tool as `operation`, its outcome, duration, company and user, never its arguments or result; `error` with the cause when it failed on our side.",
  },

  // Outbound webhooks (ADR-069)
  'webhook.delivery': {
    levels: ['info', 'warn'],
    when: 'Each try to send an event to a company’s endpoint: how it ended, the HTTP status, duration, host and company, never the path, query or body; `warn` when it failed.',
  },
  'webhooks.disabled': {
    levels: ['warn'],
    when: 'The worker started with `WEBHOOKS_DISABLED`: nothing is sent, and deliveries wait in the queue.',
  },
  'webhook.endpoint_disabled': {
    levels: ['warn'],
    when: 'An endpoint switched off after three days of failed deliveries; its company is told.',
  },
  // Jobs
  'jobs.heartbeat': {
    levels: ['info'],
    when: 'Every 5 minutes while the worker runs: no line for a while means the worker is down.',
  },
  'jobs.failed': {
    levels: ['error'],
    when: 'A job threw; pg-boss retries it if it has tries left.',
  },
  'jobs.error': { levels: ['error'], when: 'The job queue itself reported an error.' },
  'jobs.warning': {
    levels: ['warn'],
    when: 'The job queue warned, such as a slow query or bloat.',
  },

  // Calls to outside services (ADR-060)
  'sri.call': {
    levels: ['info', 'warn'],
    when: 'Each call to SRI; `warn` when SRI gave no usable answer.',
  },
  'sri.mock': {
    levels: ['warn'],
    when: 'The worker started with the mock SRI: nothing goes to SRI.',
  },
  'payphone.call': {
    levels: ['info', 'warn'],
    when: 'Each confirm sent to Payphone; `warn` with no answer or a 5xx.',
  },
  'email.call': {
    levels: ['info', 'warn'],
    when: 'Each email handed to the provider; `warn` when it failed.',
  },
  'email.sent': {
    levels: ['info'],
    when: 'A platform email (sign-up, reset, notice) was handed over, with its template.',
  },
  'email.logged': {
    levels: ['info'],
    when: 'Local only: the email written to the log instead of sent.',
  },
  'email.off': { levels: ['warn'], when: 'The worker started with email off: nothing is sent.' },
  'email.redirected': {
    levels: ['warn'],
    when: 'The worker started sending every email to one test address.',
  },
  'email.log_failed': {
    levels: ['warn'],
    when: 'A company’s email went to the provider but its email log row was not written.',
  },
  'email.webhook': {
    levels: ['info', 'warn'],
    when: 'Each event Mailgun posts: applied to an email, or ignored; `warn` when its signature or shape is refused.',
  },

  // Documents and SRI
  'documents.sequential_taken': {
    levels: ['error'],
    when: 'SRI says the document’s number is already registered (code 45).',
  },
  'documents.authorization_overdue': {
    levels: ['warn'],
    when: 'Every 15 minutes, a company has documents with no SRI answer 24 hours after reception.',
  },
  'documents.reissued': { levels: ['info'], when: 'A document was re-issued with today’s date.' },
  'documents.reissue_date_changed': {
    levels: ['warn'],
    when: 'A re-issue was skipped: the confirmed date is no longer today.',
  },
  'documents.reissue_skipped_month': {
    levels: ['warn'],
    when: 'A re-issue was skipped: it would move the document into another month.',
  },
  'documents.emailed': { levels: ['info'], when: 'The buyer’s copy was sent.' },
  'documents.email_skipped': {
    levels: ['info'],
    when: 'The buyer’s copy was not sent: email is off.',
  },
  'retention.sri_raw_cleared': {
    levels: ['info'],
    when: 'At 03:30, when it cleared SRI’s raw answers past their retention.',
  },
  'retention.notifications_pruned': {
    levels: ['info'],
    when: 'At 03:30, when it deleted in-app notifications past their retention.',
  },
  'retention.audit_pruned': {
    levels: ['info'],
    when: 'At 03:30, when it deleted activity past its category’s retention.',
  },
  'retention.email_log_pruned': {
    levels: ['info'],
    when: 'At 03:30, when it cleared email bodies or deleted email log rows past their retention.',
  },
  'retention.api_usage_pruned': {
    levels: ['info'],
    when: 'At 03:30, when it deleted API keys’ daily request counts past their retention.',
  },
  'retention.api_idempotency_pruned': {
    levels: ['info'],
    when: 'At 03:30, when it deleted the API’s stored answers past their 24 hours.',
  },
  'retention.webhooks_pruned': {
    levels: ['info'],
    when: 'At 03:30, when it deleted webhook events, their deliveries and tries past their 30 days.',
  },
  'retention.assistant_confirmations_pruned': {
    levels: ['info'],
    when: "At 03:30, when it deleted assistants' previews and confirmations past their 30 days.",
  },
  'bulk.item_failed': {
    levels: ['info'],
    when: 'One invoice of a batch was refused, with the reason’s code.',
  },
  'bulk.batch_completed': { levels: ['info'], when: 'A batch finished every item.' },
  'bulk.items_requeued': {
    levels: ['warn'],
    when: 'Batch items that lost their job were queued again.',
  },
  'purchasing.emailed': { levels: ['info'], when: 'A purchase order was emailed to its provider.' },
  'purchasing.email_skipped': {
    levels: ['info'],
    when: 'A purchase order was not emailed: email is off.',
  },
  'inventory.verified': {
    levels: ['info'],
    when: 'At 02:45, the stock check ran, with how many levels drifted.',
  },
  'inventory.drift': {
    levels: ['error'],
    when: 'A stock level differs from the sum of its ledger.',
  },

  // Billing
  'billing.daily': { levels: ['info'], when: 'At 06:00, the billing day ran, with what it did.' },
  'billing.daily_failed': {
    levels: ['error'],
    when: 'The billing day failed for one company; the others went on.',
  },
  'billing.reprice_failed': {
    levels: ['error'],
    when: 'Re-pricing an open payment for a new IVA rate failed.',
  },
  'payphone.unreachable': {
    levels: ['warn'],
    when: 'A card return could not confirm with Payphone; the sweep asks again.',
  },
  'payphone.reconciled': {
    levels: ['info'],
    when: 'The card sweep, every 5 minutes, settled or applied something.',
  },
  'payphone.reconcile_failed': {
    levels: ['error'],
    when: 'The card sweep could not settle one attempt.',
  },
  'payphone.apply_failed': {
    levels: ['error'],
    when: 'An approved card charge could not be applied to its payment.',
  },
  'payphone.amount_mismatch': {
    levels: ['error'],
    when: 'Payphone confirmed a different amount than was charged.',
  },
  'payphone.duplicate': {
    levels: ['error'],
    when: 'A second approved charge for a paid payment: refund it by hand.',
  },
  'payphone.id_lost': {
    levels: ['error'],
    when: 'Payphone’s transaction id could not be kept on its attempt.',
  },

  // Accounts and notices
  'identity.rate_limited': {
    levels: ['warn'],
    when: 'A rate limit refused an attempt, with the kind of limit (ADR-060).',
  },
  'identity.pruned': {
    levels: ['info'],
    when: 'At 03:15, the prune of expired sessions, tokens and rate-limit hits.',
  },
  'notifications.certificates_watched': {
    levels: ['info'],
    when: 'At 07:00, the certificate watch told members of expiring certificates.',
  },
  'notifications.quota_watched': {
    levels: ['info'],
    when: 'The quota watch, every 15 minutes, told members their quota runs low.',
  },
} as const satisfies Record<string, LogEventInfo>;

export type LogEvent = keyof typeof LOG_EVENTS;
