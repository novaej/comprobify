# CLAUDE.md

Primary guide for AI assistants and developers. Every rule here takes precedence over defaults. `docs/PRD.md` is the source of truth for what to build; this file is how to build it. Keep it current: it changes with every milestone.

**Status:** Milestones 1 (Identity and tenancy), 2 (Entitlements and plans), 3 (SRI engine: factura), 4 (Other SRI documents), 5 (Inventory and purchasing), 6 (Sales), 7 (Bulk invoicing), 8 (Billing) and 9 (Notifications, reports, admin) done. Milestone 10 (Production readiness and cutover) is in progress: production is live for the operator's own company since `v1.0.0` (2026-12-17), with sign-up closed; opening it to others is left, in `NEXT_STEPS.md`. Decisions are in [docs/adr/](docs/adr/README.md).

---

## Working agreements

1. **Show the diff and wait for a go-ahead before committing.** No commit without explicit approval, every time.
2. **Keep code comments short.** Say why, not what. One line is the norm.
3. **Every change updates its docs in the same piece of work.** A change isn't done until its docs are (`docs/guides/documentation-checklist.md`).
4. **Read the surrounding code and tests before changing anything.**
5. **Commit and PR titles are `type: description`** (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`). Reference requirement ids in the body (`FR-…`, `NFR-…`).
6. **Changes reach `main` by pull request only** (`docs/guides/git-flow.md`, ADR-051). Work on a `type/short-name` branch, push it, and open the PR. The owner squash-merges it once CI is green. Never push to `main`, and never publish a Release: releasing is the owner's.

---

## Project

Comprobify is a cloud ERP for Ecuadorian SMBs built around SRI electronic invoicing: one Next.js app plus one worker, sharing one TypeScript core and one Postgres database. It replaces the `comprobify` API + `comprobify-web` pair.

- Build in the order of PRD section 15. Each milestone is code + tests + docs, and its gate must pass before the next starts.
- **This repo must stand alone: the old repositories will be deleted.** Never point code, comments or docs at them for content or reasoning (no "see API ADR-038", no paths into them). Copy what's needed into this repo and state the reason in place. A carried-over ADR holds the full reasoning itself.
- PRD silent: decide, and record the decision and its reasons in an ADR.
- Reference requirement ids in commits, tests and ADRs.
- Track progress in `NEXT_STEPS.md`, which holds pending work only: remove a step in the same change that finishes it, and a milestone's section when its gate passes.
- SRI spec: Ficha Técnica v2.34, in `docs/reference/`. That folder is git-ignored and local only: never commit it, and ask the owner for the PDF if it's missing.

---

## Commands

```bash
pnpm install
pnpm dev                 # web + worker in watch mode
pnpm db:setup            # roles and databases on the local postgres18 container (see GETTING_STARTED.md)
pnpm db:migrate          # as the owner role: SQL migrations, then pg-boss schema and queues
pnpm db:reset <local|test|e2e|all>  # drop, recreate and migrate a local database; local asks first
pnpm db:seed             # reset the local database and fill it with made-up companies, keeping super admins (ADR-086, docs/guides/demo-data.md)
pnpm db:copy-production  # last resort for a problem nothing else reproduces: a copy of production as the local database (ADR-085, docs/guides/production-copy-locally.md)
pnpm db:generate         # new migration from the Drizzle schema
pnpm lint                # also enforces the core module boundaries
pnpm format              # Prettier; format:check in CI
pnpm typecheck
pnpm test                # unit, no database
pnpm test:integration    # real Postgres, RLS on, app role, database name must end in _test
pnpm test:bulk-gate      # Milestone 7 gate: 1,000-item batch beside another company's invoices, on the mock SRI; minutes, on a freshly reset test database
pnpm test:e2e            # Playwright, against the built app or E2E_BASE_URL; its own _e2e database
pnpm build
pnpm stack:up            # Docker stack on :8080: caddy, migrate, web, worker, using the postgres18 container
pnpm stack:down
pnpm test-certificate <ruc> [days]  # a test P12 (password: secret) to try onboarding locally; days: expires that soon
pnpm super-admin <email>      # give an existing account the platform area (--revoke takes it away)
pnpm bench:signing            # what building, XSD-checking and signing an invoice costs (ADR-013)
pnpm run-job <queue>          # run a scheduled job now, locally or on staging (the QA script uses it)
pnpm catalog:apply --super-admin <email> [--commit]  # bring the plans, limits and prices to platform/launch-catalog.ts, before launch; after it, the platform area (ADR-077)
pnpm --filter @comprobify/docs dev  # the docs site (docs.comprobify.com), ADR-051
pnpm docs:openapi        # rewrite the docs site's copy of the OpenAPI document after an API change (ADR-075)
pnpm rotate:cert-key [--commit]  # re-encrypt the stored certificate keys under CERT_ENCRYPTION_KEY, reading CERT_ENCRYPTION_KEY_PREVIOUS (ADR-052, docs/guides/certificate-key-rotation.md)
pnpm rotate:auth-secret [--commit]  # re-encrypt the two-step secrets and OAuth signing keys under AUTH_SECRET, reading AUTH_SECRET_PREVIOUS (ADR-082, docs/guides/auth-secret-rotation.md)
pnpm perf <seed --super-admin <email> | pages | bulk | signing>  # the Milestone 10 load test, on staging's mock SRI only (ADR-053, docs/guides/load-test.md)
pnpm import:sri-invoice --ruc <ruc> --access-key <key> --as <email>  # a factura issued elsewhere (SRI's free system), read back from SRI; a dry run unless --commit (ADR-049, docs/guides/sri-invoice-import.md)
```

---

## Architecture

```
apps/web        Next.js: UI, server actions, route handlers. Thin adapters only.
apps/worker     Job runner. Registers handlers from core.
packages/core   Domain modules. All business logic. No Next.js imports.
packages/db     Drizzle schema, SQL migrations, RLS helpers, seeds.
packages/ui     Shared shadcn components and design tokens.
packages/config Env parsing (Zod), the logger and the shared tsconfig.
tests/          Integration and E2E tests, each its own workspace package.
docs/           See PRD section 13.
infra/          Compose files, Caddyfile, Postgres bootstrap, scripts.
```

Both processes run from one Docker image. Postgres holds data, sessions and the job queue. There is no Redis or RabbitMQ.

---

## Critical rules

1. **Business logic lives in `packages/core`** (NFR-ARCH-1). Never in a React component, server action or route handler.
2. **Core functions take the actor context first** and a transaction handle optionally (NFR-ARCH-5). They never read `process.env` and never touch `Request`/`Response`.
3. **Modules call each other's public `index.ts`**, never each other's tables (NFR-ARCH-4). A cross-module workflow is one service function that owns the transaction.
4. **Core inputs and outputs are Zod schemas** (NFR-ARCH-2).
5. **Errors are `DomainError` with a stable `code`** (NFR-ARCH-6).
6. **Permissions are enforced in core.** Page and action checks are extra layers, never the only one (FR-ROLE-3).
7. **All data access goes through `withTenant`, `withUser` or `withSystem(reason, …)`** (NFR-SEC-2). `withUser` is for identity lookups only: the user's own memberships and organizations (ADR-010). `db.findApiKey(hash)` is the one read before a company is known: an API key's id and company, through `app_resolve_api_key` (ADR-068). System context needs a real reason string and is logged at `debug` (ADR-060); the super admin area uses it for cross-tenant reads, which its activity log records. The one exception is `db.identity`, for the global identity tables only (ADR-009).
8. **Every tenant-owned table has `tenant_id` and forced RLS with the fail-loud policies** (NFR-SEC-1). Use `app_enable_tenant_rls()` in the migration; the catalog test fails otherwise.
9. **The app role is never a superuser or `BYPASSRLS`** (NFR-SEC-4). Migrations run as the owner role, and the app refuses to boot on a role that bypasses RLS. System context switches to `comprobify_system` for its transaction (ADR-056): a right granted to or revoked from the app goes to both roles, or the catalog test fails.
10. **Enqueue jobs in the same transaction as the business write**, through the transaction handle and `jobs.enqueue`, never pg-boss directly. Never send from the pooled connection after commit. The one exception is Better Auth's emails, whose write isn't ours (ADR-009). `jobs.enqueue` also carries the trace, so the job's lines join the action that caused it (ADR-062).
11. **Job handlers are idempotent** (NFR-JOB-1): re-fetch by id, check state, then act. Schedules are declared in code with an explicit time zone (NFR-JOB-2).
12. **No hard deletes.** Use status or `active`. The app role has no `DELETE` grant on application tables. The exceptions are functions the app can only call in system context: twin reset (`app_reset_twin`, PRD glossary, ADR-043) and the retention prunes (`app_prune_notifications`, `app_prune_audit_events`, ADR-064; `app_prune_email_log`, ADR-065; `app_prune_webhooks`, ADR-073; `app_prune_assistant_confirmations`, ADR-074). The activity log, which the app never updates, has one such function too: `app_anonymize_audit_labels` (ADR-083).
13. **Never interpolate SQL.** Use Drizzle or `sql` parameters; lists go in as arrays. Lint refuses `sql.raw`, and raw SQL text that isn't one literal written in place (ADR-004).
14. **Never use floats for money or quantities.** `numeric` in the database, a decimal library in the domain.
15. **All date decisions use Ecuador time** (UTC-5, no DST) through one helper module. Servers run UTC.
16. **Migrations are forward-only**, set `lock_timeout`, and never get edited once merged.
17. **Status CHECKs and triggers are generated from the TypeScript definition** (FR-DOC-3). Never keep two hand-written copies.
18. **Every UI string is in the message files.** Spanish is the default, English secondary. Numbers and money a person reads go through `@comprobify/core/format` (`formatMoney`, `moneyFormat`, `costFormat`, `numberFormat`): Spanish reads $1.234,50, English $1,234.50. Messages never hold a `$`; lint refuses `new Intl.NumberFormat` elsewhere.
19. **Every screen looks and behaves like the others** (FR-UX-2). Build it from the shared blocks in `apps/web/src/components/` (page header, stack table, section card, form and confirm dialogs, toned badges, empty state, banner, `ChoiceSelect`, `Combobox`, `PasswordInput`), copying the structure of an existing screen of the same kind. No hand-rolled headers, lists or native selects; anything destructive or immediate asks first. `look()` in the E2E suite runs axe on every screen it reaches.
20. **English for identifiers, tables and columns.** Spanish only where SRI mandates it (XML element names).
21. **Log fields are an explicit allow-list.** Never log headers, query strings, tokens, P12 data or request bodies. Every call to an outside service is one line from its client (`sri.call`, `payphone.call`, `email.call`, ADR-060). Each line's `event` is a name from `LOG_EVENTS`, tabled in `docs/guides/log-events.md` (ADR-061). Never pass `traceId`, `jobId` or `queue` by hand: the log context adds them inside a job, and a new entry point that runs work outside one (a process, a script) opens `withLogContext` with a fresh `traceId` (ADR-062).

---

## Tenancy in one paragraph

Deployment environment (`APP_ENV`: local, staging, production) and tenant mode (`TEST`, `PRODUCTION`) are separate. A test twin is another `tenants` row linked by `twin_of`, isolated by normal RLS; there is no sandbox schema and no environment column. `twin_of` is used only by the switcher, certificate copy, plan inheritance, membership mirroring and master-data copy. The side is the session's, shared by its tabs: after go-live only Owner, Admin and members given `test_copy_access` may open the twin, and each action carries the tenant its page showed (ADR-084). Memberships are mirrored as rows in the twin, so its own RLS reads them. The session's `active_tenant_id` picks the tenant, and `resolveActor` builds the actor context from the membership. The super admin area is platform work, outside any tenant (ADR-010). Ambiente is `2` only for a `PRODUCTION` tenant on the production deployment, computed in one function (FR-ONB-6).

---

## Common mistakes

From the old systems (PRD Appendix B). Each came from a real incident.

1. Deriving billing period dates from "now" except for the first period and promotion. Anchor to the previous period end and clamp month-end arithmetic.
2. Wrong daily billing order. It is seat changes, then tier changes, then renewals.
3. Pricing a deferred period at today's price. Use the price and seat count in effect on the date it starts.
4. Signing before XSD validation, or ignoring element order.
5. Single-use tokens consumed on `GET`. Link scanners prefetch: `GET` checks, `POST` consumes.
6. Logging auth headers or query strings.
7. `parseInt` on a UUID. Parse UUIDs as UUIDs.
8. Letting `NaN` reach the database, where it is a valid numeric. Check that source fields exist.
9. Treating an empty env var as unset. `parseFloat('')` is `NaN`. Validate config at startup.
10. Excluding files read at runtime from the Docker image through `.dockerignore`.
11. Leaving Cloudflare email obfuscation on for app hosts. It breaks proxied HTML containing emails.
12. Leaving a SQL client open during a deploy. It blocks migrations. Set `lock_timeout` and wait for health.
13. Restoring a production copy with email, webhooks and payments still live.
14. Changing a state transition in code but not in the DB trigger. Generate both from one source.
15. Sharing one rate limiter across abuse vectors, or using an in-process store with several instances.
16. Counting background polling as user activity for session idle timeout.
17. Payphone: confirm within 5 minutes, persist the vendor id even if saving the outcome fails, never apply a duplicate charge, minimum charge $1.00.
18. Displaying a payment from the subscription's current tier. Use `total_amount` and the payment's target tier and interval.

Found while setting up this repo:

19. Creating queues from the web or worker process. `createQueue` runs DDL for partitioned queues, so queues come from the registry in the migrate step, as the owner role.
20. Treating `FORCE ROW LEVEL SECURITY` as owner-exempt. A migration that reads rows of an RLS table needs `app.rls_system`, set and cleared in its SQL: a data migration, and also adding a foreign key to a table with RLS and rows, because Postgres validates it with a query.
21. Reusing role names from other projects. Postgres roles are cluster-wide and the local `postgres18` container is shared, so another project's `comprobify_*` role there would collide with this repo's `comprobify_owner` and `comprobify_app`. The migrations name the app role, so its name is fixed once a deployed database has run them (ADR-050).
22. Keeping a server singleton in a module variable in `apps/web`. Next bundles `instrumentation.ts` and routes separately, so each gets its own copy. Keep it on `globalThis`.
23. Leaving a pino transport, or any other `serverExternalPackages` entry, out of `apps/web`'s dependencies. Inside a Next build they resolve from the app, so `pino-pretty`, `@logtail/pino` and `pdfkit` must be listed there too.
24. Deciding the log format from `APP_ENV`. The image has no `pino-pretty`, so pretty logs crash it. `LOG_FORMAT` decides, and the stack forces `json`.
25. Using `instanceof` on errors in `apps/web`. Next bundles core more than once, and the runtime on `globalThis` comes from another bundle than the action, so `instanceof DomainError` fails. Use `isDomainError`, which checks a `Symbol.for` brand.
26. Giving a form an `action` prop. React 19 resets it after the action runs, so an error wipes what the user typed. Use `useFormAction`, which submits through `onSubmit`.
27. Reading the session from `headers()` in a server action. It keeps the cookies the request arrived with, so after Better Auth rotates the session (2FA setup) the page sees no session. `currentHeaders()` builds the Cookie header from `cookies()`, which has the new one.
28. Redirecting from a server action that changes the organization or its mode without `revalidatePath(`/${locale}`, 'layout')`. Pages in `(shell)` share its layout, which the client reuses, so the badge, banners and switcher stay stale.
29. Expecting RLS to refuse a write. A policy-denied `UPDATE` matches no rows and succeeds. Guard writes that must fail loud with a trigger that raises, as `app_protect_platform_table` does.
30. Importing a constant from a `'use client'` file into a server component. It arrives as a client reference, not the value, so a lookup quietly returns `undefined`. Shared constants go in a plain module both can import.
31. Leaving a database pool's size unset. node-postgres allows 10 a pool, and each process has two (its queries' and pg-boss's), which is more than the smallest cluster's 22 together. Every pool takes its share of the budget (ADR-054).
32. Telling a company once per document from a sweep. A day of SRI's silence is hundreds of emails, and Mailgun disables the account. A sweep tells each company once, with the count (ADR-055).
33. Putting an `OR` in an RLS policy. Postgres can't use either side as an index condition, so a query that leaves the tenant to RLS reads every company's rows, and a plpgsql check in it runs once a row. The tenant policy is one equality on a subquery; system context is a role of its own (ADR-056).
34. Loading every row into the web to show a page of them. A page reads what it shows, and sums are worked out in Postgres (ADR-024, ADR-053).
35. Importing code from a workspace package listed only in `devDependencies`. A type import vanishes at build time, so it works until the first value import; then the image, which installs production dependencies only, can't find the package at start, while CI and E2E pass on the dev install. `v1.2.0`'s first deploy stopped at migrate this way. A package imported at runtime goes in `dependencies`; CI's Docker job loads core, db and config inside the image to catch it.
36. Writing Next.js from memory. Next 16.5 is newer than most training data, and its APIs and conventions changed: check the docs it ships, `apps/web/node_modules/next/dist/docs/`, or its source, before relying on one. `next dev` would write that hint to an `AGENTS.md` of its own; `agentRules: false` keeps this file the one guide.

**Left behind on purpose** (never port): reserved API keys and pool, `requireInternalService` and the BFF secret, P12-based recovery and `alreadyLinked`, promotion key mirroring, tenant = API key identity, duplicated rows across databases, the notification-sync webhook receiver, the `sandbox` schema and `tenants.sandbox`, RabbitMQ with `pending_effects` and its sweep, droplet cron jobs, two migration tools.

---

## SRI

Read PRD sections 5.8 and 6 before touching documents. `docs/domain/sri.md` expands them from Milestone 3. The rules most often broken:

- Reception codes 43 and 70 mean SRI holds the document: `RECEIVED`, never `RETURNED`.
- Only transport errors are retried. A clean SRI answer never is.
- A rejected document is corrected and resent as the same row and sequential. Never a new number.
- Issue date is the transmission day, in Ecuador time.
- The RIDE is built from the authorized XML, never from live data.

---

## Key files

| Path | What |
|---|---|
| `docs/PRD.md` | Requirements and delivery plan |
| `NEXT_STEPS.md` | Current progress and open work |
| `docs/adr/` | Decisions and why |
| `packages/db/src/context.ts` | `createDatabase`, which gives `withTenant` and `withSystem` |
| `packages/db/src/boot-guard.ts` | Boot guard and the catalog check it shares with the test |
| `infra/postgres/bootstrap.sql` | Local roles and databases |
| `packages/db/migrations/` | Reviewed SQL migrations |
| `packages/config/src/env.ts` | Env schemas per process |
| `packages/config/src/logger.ts`, `packages/config/src/log-events.ts`, `packages/config/src/log-context.ts` | Allow-listed logger, the catalog of log events every line's `event` comes from (ADR-061; tabled in `docs/guides/log-events.md` with the Better Stack alerts on them), and the log context that adds a job's and its trace's ids to every line (ADR-062) |
| `packages/core/src/kernel/` | Actor context (with its `standing`), `DomainError`, `Clock`, entitlement checks, the write block in `requirePermission` (ADR-031), Ecuador time (`ecuador-time.ts`, the one place for rule 15), keyset paging (`keyset.ts`, ADR-047), how numbers and money read (`format.ts`, `@comprobify/core/format`, rule 18) |
| `packages/core/src/jobs/` | Queue registry and schedules |
| `packages/core/src/identity/` | Better Auth setup, rate limits, sessions and idle timeout |
| `packages/core/src/tenancy/` | Organizations and twins, roles and permissions, actor context, ambiente |
| `packages/core/src/entitlements/` | Feature key registry, the starting modules and plans, `syncCatalog`, subscriptions and their periods (`periods.ts`: `periodEndFrom`, `quotaWindow`, ADR-028), the resolver, the catalog editors' rules on notice (ADR-011) |
| `packages/core/src/platform/` | The super admin's workflows: companies, their plans, add-ons, Personalizado, complimentary, overrides; editing plans and modules; the catalog Comprobify sells (`launch-catalog.ts`) and `applyLaunchCatalog` (`catalog-apply.ts`, ADR-077); anonymizing a client or provider on request (`anonymize.ts`, ADR-083) |
| `apps/web/src/app/[locale]/(marketing)/`, `apps/web/src/components/marketing/` | The public landing, pricing, support, privacy and terms pages (FR-UX-5; the legal texts as published, once the operator's details are set, ADR-076); pricing is read live by `publicPricing` (`packages/core/src/billing/public-pricing.ts`), cached 30 s in `server/public-pricing.ts`; what search engines see (metadata, `sitemap.ts`, `robots.ts`, the share image) is in `lib/seo.ts`, ADR-063 |
| `apps/web/src/app/[locale]/(admin)/` | The platform area, outside any company (`loadPlatform`); `admin/prices/` is the price editor; `admin/payments/` (review and proofs), `admin/invoicing/` and `admin/cards/` the operator's billing work, `admin/notifications/` the operator's notices, `admin/jobs/` the queues, failed jobs and documents overdue at SRI (core in `platform/jobs.ts`), `admin/activity/` the platform log (`platform/activity.ts`), `admin/exchanges/` a document's calls to SRI for support (`platform/exchanges.ts`, `documents/exchanges-support.ts`, ADR-038) (core in `billing/operator.ts`, recording an invoice in `platform/billing.ts`) |
| `packages/core/src/sri/` | SRI catalogues (from `packages/db/src/schema/sri.ts`), totals and rounding (ADR-012), access keys, the factura builder, XSD validation and the XAdES-BES signer (ADR-013), the SOAP client and the mock SRI (ADR-014) |
| `packages/core/src/documents/` | `createInvoice` (the FR-DOC-2 pipeline), the send and authorize handlers and their calendar (`sending.ts`, `calendar.ts`), the next-day and manual re-issue (`reissue.ts`), correction (in `create-invoice.ts`), void (`void.ts`), the stock side of SRI's answers (`stock.ts`, ADR-020), invoicing a sale order (`order-invoice.ts`, ADR-022), the RIDE and buyer's copy (`ride.ts`; drawing in `sri/ride-*.ts`), status machine checks and sequentials; the table, transitions and trigger generator are in `packages/db/src/schema/documents.ts` (FR-DOC-3) |
| `apps/web/src/app/[locale]/(app)/(shell)/documents/` | The document list, invoice form and detail, with the RIDE and XML routes |
| `apps/web/src/app/[locale]/(app)/(shell)/plan/` | Plan y pagos: the plan and its changes, packs, open payments by transfer or card (`payment-card.tsx`, Payphone's widget in `payphone-checkout.tsx`), the card return page that confirms on load (`card-return/`), the proof files route |
| `apps/web/src/app/[locale]/(app)/(shell)/inventory/` | Stock list, a product's stock and movements, adjustments, the opening import, valuation and its CSV |
| `apps/web/src/lib/invoice-totals.ts` | The form's exact totals, held to core's by a test |
| `packages/core/src/inventory/` | The stock ledger: `applyMovement` (the one way stock changes; `moveStock` for the worker), the weighted average cost rules (`cost.ts`, ADR-018), and what documents do to stock (`document-stock.ts`, ADR-020); the tables are in `packages/db/src/schema/inventory.ts` |
| `packages/core/src/parties/`, `packages/core/src/catalog/` | Clients and providers with identification checks; products and services (FR-MD-1, FR-MD-2, FR-MD-3); their CSV import and export (`clients-import.ts`, `import.ts`), read by `kernel/csv-table.ts` and shown by `apps/web/src/components/csv-import-dialog.tsx`, which every CSV import shares |
| `packages/core/src/purchasing/` | Purchase orders: numbers, revisions, receiving into stock (`receipts.ts`), the PDF and its email (`order-pdf.ts`, `email.ts`), the status machine (`status.ts`; the tables and transitions are in `packages/db/src/schema/purchasing.ts`, ADR-019) |
| `apps/web/src/app/[locale]/(app)/(shell)/purchase-orders/` | The order list, form (new and edit), detail, receive screen and PDF route |
| `packages/core/src/sales/` | Sale orders: numbers, revisions, holding goods on confirm and releasing them on cancel (`orders.ts`), what invoices cover and the order's status (`invoicing.ts`, ADR-022), the status machine (`status.ts`; the tables and transitions are in `packages/db/src/schema/sales.ts`, ADR-021) |
| `apps/web/src/app/[locale]/(app)/(shell)/sale-orders/` | The order list, form (new and edit), detail and the form that invoices it |
| `packages/core/src/billing/` | Billing: prices and their history (`prices.ts`: `priceOn`, the editor, the notice rule, the same-day replacement of a price nobody pays yet; placeholders in `starting-prices.ts`, ADR-027, ADR-079); payments, proofs, review, refunds and `applyVerifiedPayment`, the one place a payment becomes access (`payments.ts`, ADR-029); plan changes, seats, add-ons and cancellation (`changes.ts`, ADR-030); document packs and their buying (`packs.ts`, `buyPack`, ADR-031); the daily renewal cycle (`daily.ts`: `runBillingDay`, `BILLING_DAYS`, ADR-032; a complimentary company's paid period closed when it ends, ADR-087); card payments through Payphone and their sweep (`payphone.ts`, the client in `payphone-gateway.ts`, its fake in `@comprobify/core/testing`, ADR-033); the IVA rate by date (`iva.ts`, ADR-034); Personalizado billed and a paying company moved to it (`custom.ts`, ADR-035), billing emails (`notify.ts`); the tables are in `packages/db/src/schema/billing.ts` |
| `packages/core/src/bulk/` | Batches of invoices: starting one from sale orders or from a CSV of lines (`csv.ts`, `startCsvBatch`; the invoice is made by `documents/csv-invoice.ts`), the item job (`processItem`), the fair-queuing feeder (`feed.ts`), the completion sweep, retry, and the stack view's reads (`batches.ts`, `process.ts`; the tables and transitions are in `packages/db/src/schema/bulk.ts`, ADR-026) |
| `apps/web/src/app/[locale]/(app)/(shell)/bulk-invoicing/` | The batch list, the form that starts one from sale orders, and the stack view with its retry; `apps/web/src/app/[locale]/(admin)/admin/queue/` is the platform's read-only queue page |
| `packages/core/src/reports/`, `apps/web/src/app/[locale]/(app)/(shell)/dashboard/`, `.../reports/` | The dashboard (`dashboard()`) and the reports (`runReport()`, one shape for all, shown by `reports/[report]` and downloaded by its `csv` route; `server/report-table.ts` writes the cells), composed from reads in `documents/figures.ts` and `inventory/low-stock.ts` (FR-REP-1 to FR-REP-3; the accountant's ZIP is `accountant.ts`, written by `kernel/zip.ts`) |
| `packages/core/src/receivables/` | Payments received for invoices, the balance and status, and the aging report (`payments.ts`, `aging.ts`; ADR-024); the table is in `packages/db/src/schema/receivables.ts` |
| `apps/web/src/app/[locale]/(app)/(shell)/receivables/` | The aging report and the actions that record and void a payment (shown on the invoice's page) |
| `packages/core/src/masterdata/` | What go-live copies from the twin to the real company: products, clients, providers, templates (ADR-025) |
| `packages/core/src/sri-import/`, `apps/worker/src/import-sri-invoice.ts` | A factura issued outside Comprobify, read back from SRI by its access key and kept as history through `documents/imported.ts` (`importSriInvoice`, ADR-049, `docs/guides/sri-invoice-import.md`) |
| `packages/core/src/agreements/` | Legal texts (`texts/*.md`, kept as drafts by the migrate step, published by the super admin in `platform/agreements.ts` and `admin/legal/`, ADR-076), personalization, acceptance, the public pages' read |
| `docs/legal/review-notes.md` | What changed in the legal texts and the open legal questions |
| `packages/core/src/notifications/` | The notification centre: the catalogue of types with their channels, defaults, audience and mandatory flag (`catalog.ts`), `notify` (the one way to tell a company, in the caller's transaction), what a member reads and sets (`queries.ts`), and `announce` / `deliverNotificationEvent` (`events.ts`) for events with no actor at hand, queued in the transaction that caused them, and `watchCertificates` (`watch.ts`; `watchQuota` is in `documents/quota-watch.ts`) for the warnings a schedule finds, and `platform.ts` for the operators' own notices (`tellOperators`, `announceOperators`, the super admin's reads); the tables are in `packages/db/src/schema/notifications.ts`, ADR-036 |
| `apps/web/src/app/[locale]/(app)/(shell)/notifications/`, `apps/web/src/components/notifications/` | The Notificaciones page with its preferences, and the bell in the top bar |
| `packages/core/src/audit/` | `recordAudit` (same transaction as the change), the activity list in two categories, ACCOUNT and OPERATIONS (`listAuditEvents`; the lists of actions are in `packages/db/src/schema/audit.ts`, ADR-041), `recordDataExport`, sign-ins |
| `packages/core/src/tenancy/settings.ts` | Tax data, branches, issue points, their document types (mirrored in the twin), and the sequentials of the company in use, forward only (ADR-039) |
| `packages/core/src/tenancy/twin-reset.ts` | Twin reset: `resetTwin` empties the test copy through `app_reset_twin` and copies the company's master data back (ADR-043) |
| `packages/core/src/tenancy/members.ts` | Invitations, role changes, removal, issue-point restrictions, the ownership transfer (ADR-044), all mirrored in the twin |
| `packages/core/src/tenancy/api-keys.ts`, `apps/web/src/app/[locale]/(app)/(shell)/integrations/` | API keys (ADR-068): `createApiKey` (shown once, stored hashed), `revokeApiKey`, `listApiKeys`, and `resolveApiKey`, which turns a request's key into an actor context through `db.findApiKey`; each key's daily requests (`api-key-usage.ts`); the **Integraciones** page that makes and revokes them |
| `packages/core/src/api/`, `apps/web/src/app/v1/`, `apps/web/src/server/api.ts` | The public API (ADR-067, ADR-071): the `/v1` reads, which reshape the screens' own functions (`v1.ts`), RFC 7807 problems and the status of each error code (`problems.ts`), the rate limiter (`limits.ts`), issuing with the buyer as data and the RIDE and XML (`issuing.ts`, ADR-072), the 24-hour answers to an Idempotency-Key (`idempotency.ts`), SRI's catalogues (`catalogs.ts`), the OpenAPI document from the same schemas (`openapi.ts`); each route handler is one `apiGet` or `apiPost` call, which takes the key, checks `API_ACCESS` and the limit, and logs `api.request`; `lib/hosts.ts` keeps `/v1` on `API_URL`'s host |
| `packages/core/src/webhooks/`, `.../integrations/webhooks/` | Outbound webhooks (ADR-069, ADR-073): endpoints, their secrets and the URL check (`endpoints.ts`, `address.ts`), `emitWebhookEvent` in the change's transaction (`events.ts`; the documents' events in `documents/webhooks.ts`, with the Mailgun bridge), the signed delivery and its retry calendar (`deliver.ts`, `signing.ts`, the guarded client in `client.ts`), test and resend (`manual.ts`), the delivery log (`deliveries.ts`) and its prune (`prune.ts`); the tables are in `packages/db/src/schema/webhooks.ts`; `WEBHOOKS_DISABLED` stops the worker sending |
| `packages/core/src/assistants/`, `packages/core/src/identity/oauth.ts`, `apps/web/src/app/[locale]/(oauth)/`, `apps/web/src/app/mcp/` | The MCP server and its OAuth (ADR-070, ADR-074): Better Auth's `mcp()`, `jwt` and `cimd` plugins and the authorize-again path (`identity/oauth.ts`); grants, the company step, consent, the lists and revoking (`grants.ts`); the endpoint that checks the token, the grant and the actor on every call, and the read tools (`mcp.ts`); the previews and `confirm_action` over `assistant_confirmations` (`actions.ts`) and their prune (`prune.ts`); the sign-in, company and consent pages; `/api/auth/[...all]` mounts Better Auth for the OAuth routes only; **Asistentes conectados** in the account, **Asistentes de IA** on Integraciones |
| `packages/core/src/certificates/` | P12 parsing, the RUC match, key encryption with key ids and a previous key for rotation (`key-cipher.ts`, ADR-052; the re-encryption is `tenancy/certificate-keys.ts`) |
| `packages/core/src/testing/` | Test helpers, such as generated P12 files (`@comprobify/core/testing`), and the demo data `pnpm db:seed` writes (`demo-data.ts`, ADR-086) |
| `packages/core/src/email/` | Email templates (`templates.ts`, the layout), the copy and its placeholders (`copy.ts`, `DEFAULT_COPY`), the published versions read by the worker (`store.ts`: `loadCopy`, `syncEmailTemplates`), Mailgun and the local log provider; provider builders are used only in `apps/worker/src/index.ts` (lint-enforced), so every email goes through one wrapped path (ADR-037); its outermost layer, `withEmailLog` (`log.ts`), writes a company's emails to its email log, shown by `apps/web/src/app/[locale]/(app)/(shell)/emails/` (ADR-065); Mailgun's delivery events arrive at `apps/web/src/app/api/webhooks/mailgun/` and are recorded by `recordMailgunEvent` (`webhook.ts`, ADR-066) |
| `packages/core/src/platform/email-templates.ts`, `apps/web/src/app/[locale]/(admin)/admin/emails/` | The super admin's email editor: drafts, preview, test to oneself, publish, history (FR-NOT-3, FR-ADM-4) |
| `apps/web/src/server/session.ts` | `getSession` and `requireSession` for pages |
| `apps/web/src/server/request.ts` | `currentHeaders()` and `requestMeta()`: the cookies as they are now, and the client address |
| `apps/web/src/server/shell.ts` | `loadShell`: session, organizations, active organization, actor, certificate status |
| `apps/web/src/components/shell/` | Sidebar, organization switcher, top bar |
| `apps/web/src/components/feature-locked.tsx` | What a page shows when the plan lacks its feature |
| `apps/web/src/components/` | The shared screen blocks every page is built from (rule 19) |
| `tests/e2e/look.ts` | axe on every screen, both themes; `E2E_SCREENSHOTS=<dir>` saves desktop and phone shots |
| `packages/ui/` | Design system: tokens, components, theme |
| `apps/web/messages/` | UI strings, `es` and `en` |
| `apps/web/src/server/runtime.ts` | The web process's env, logger, database and jobs |
| `tests/integration/rls-catalog.test.ts` | NFR-SEC-5 catalog test |
| `tests/integration/isolation-sweep.test.ts` | Every tenant table, from the catalog, proven isolated between companies and twins |
| `tests/e2e/smoke.spec.ts` | Playwright smoke test |
| `Dockerfile`, `infra/compose.yaml` | The image and the local stack |
| `infra/terraform/`, `infra/deploy/`, `.github/workflows/` | Staging and production: the droplet and the stack on it (ADR-048); the pipeline: `ci.yml` (pull requests), `main.yml` (a merge to `main`: E2E and staging's Terraform), `deploy-staging.yml` (staging, by hand), `production.yml` (a Release), `infrastructure.yml` and `infrastructure-job.yml`, `deploy.yml` (ADR-051); `apps/web/src/lib/hosts.ts` splits the landing and app hosts |
| `docs/deployment.md`, `docs/deployment-reference.md` | Bringing an environment up; every GitHub secret and variable and each environment's `RUNTIME_ENV` |
| `docs/guides/git-flow.md` | Branches, pull requests, releases, hotfixes and the GitHub rulesets |
| `apps/worker/src/perf.ts`, `docs/guides/load-test.md` | The load test and its procedure and results (ADR-053) |
| `docs/security-review.md` | The security reviews: each finding, its severity and fix, and what was checked |
| `apps/web/src/lib/security-headers.ts` | The headers every response carries (PRD 9.3), and the pages' script policy with its per-request nonce, set by `apps/web/src/proxy.ts` (ADR-058) |
| `docs/runbooks/` | What the operator does when something goes wrong in production: SRI down, overdue authorizations, failed jobs, payment review, Payphone charges not applied, certificate expiry, stock drift, a production copy run safely |
| `docs/guides/backups-and-restore.md` | What is backed up, the restored copy's safety settings, the quarterly drill, restoring production, pg-boss's index rebuilds |
| `apps/docs/` | The docs site at docs.comprobify.com (VitePress), published by `docs.yml` (ADR-051): the user guide in Spanish (`guia/`, ADR-057; English under `en/guide/` points to it for now), opened from the app's **Ayuda** button (`guideUrl` in `apps/web/src/lib/docs.ts`); the API under `api/` (ADR-075): concept pages in Spanish, the reference drawn by `.vitepress/theme/ApiReference.vue` from `api/openapi.json`, a copy of the API's OpenAPI document that `packages/core/src/api/openapi-snapshot.test.ts` holds to it (`pnpm docs:openapi` rewrites it), and a page per error code from `api/errors.json`, whose statuses the same test checks |
| `.github/workflows/ci.yml` | CI |
| `docs/architecture.md`, `docs/guides/` | How the system fits together, and how to work in it; `guides/repo-structure.md` explains the folders and layers and why |
