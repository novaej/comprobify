# Changelog

All notable changes are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- The user guide has a page on SRI's recent resolutions (`guia/normativa-sri`): what each asks, from when, what Comprobify does and what is left to the company.

### Changed

- The product form says the GTIN (the barcode's number) goes in the auxiliary code, and the user guide explains SRI's new rule (resolution NAC-DGERCGC26-00000059).

### Fixed

- Invoices made from a sale order, one by one or in bulk, now carry each product's auxiliary code. They left it empty, so the RIDE and the XML had none.

### Security

- ws 8.23.4 for the docs site's deploy tool (GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr, GHSA-25qv-j4h4-x525 and GHSA-8862-65x6-997w, high), and glob 14.0.9 for Sentry's build plugin (GHSA-hp5p-9wvv-f553 and GHSA-c2rc-mfgr-7g6v, medium). Neither serves a request in the app.

## [1.7.1] - 2026-12-30

### Changed

- **Plan** says when the document count starts again: its last day, and the day it goes back to zero, or that it does when the plan is renewed.

- The worker refuses to start when `EMAIL_FROM` or `EMAIL_FROM_DOCUMENTS` isn't an address on `MAILGUN_DOMAIN`. From another domain, Mailgun shows a sender of its own and the mail lands in spam: production's account emails went out that way. `EMAIL_FROM` now defaults to `no-reply@mg.comprobify.com`.

### Fixed

- A deploy no longer answers with errors while it replaces the web (ADR-088): Caddy holds requests until the new one is up. The web also stops at once again: an AI assistant's open connection, waiting to hear of tool changes that never come, had been holding it for 30 seconds.

- The background signal that keeps a session alive no longer reaches Sentry as an error when it's lost, as during a deploy: the next input sends it again.

- A company made complimentary after paying for a period (ADR-087): its document quota never renewed again, turning complimentary off later treated the old date as an unpaid renewal, and a past due company stayed blocked. The paid period is now closed when it ends, and at once if it already had.

## [1.7.0] - 2026-12-30

### Added

- `pnpm db:seed` (ADR-086) resets the local database and fills it with made-up companies: one live with documents, orders, stock and payments in every state, one still in Pruebas, and one with a payment to review. Super admin accounts are kept, with their password and two-step, and `SEED_COMPANY_*` in `.env` adds one's own company with its signature. The guide is `docs/guides/demo-data.md`.

- `pnpm db:copy-production` (ADR-085) replaces the local database with a copy of production, for a problem nothing else reproduces. It brings no queued job, session or key, so nothing is sent and no company's signature opens. It refuses to run unless email, webhooks and SRI are in safe mode, and a failure leaves the local data as it was. The guide is `docs/guides/production-copy-locally.md`.

### Changed

- The menu's badge, the yellow stripe and the banners say who answers the documents: **Simulador del SRI** with `SRI_MOCK_MODE`, **SRI Pruebas**, or **SRI Producción**. A live company on a local or staging system used to read **SRI Producción**, though nothing there reaches it (FR-ONB-6). Production reads as before.

### Security

- minimatch 11.0.30 (GHSA-p9q2-3w37-w9wr, medium): repeated merge keys cost CPU when a pattern compiles. Only eslint and Sentry's build plugin bring it, at build time.

## [1.6.0] - 2026-12-29

### Added

- After go-live, Pruebas is for the owner, admins and the members they open it to (ADR-084): other roles work only in Producción and don't see the switch, unless an owner or admin ticks **Puede usar Pruebas** for them on **Usuarios** (logged). Migration `0096` adds `memberships.test_copy_access`.

- Anonymizing a client or provider on request (ADR-083), as the privacy policy and the DPA promise: **Administración → Empresas →** the company **→ Anonimizar un cliente o proveedor** finds the entry by identification, in the company and its test copy, and erases its name, identification and contact details. The activity log stops naming it. It's refused while one of the company's documents names it, unless SRI refused that document; once anonymized, the entry can't be edited or reactivated. Migration `0095` adds `anonymized_at` and the log function.

- Rotating `AUTH_SECRET` (ADR-082): `AUTH_SECRET_PREVIOUS` keeps the old secret readable while the new one signs and encrypts, and `pnpm rotate:auth-secret [--commit]` moves every two-step secret, backup-code list and OAuth signing key under the new one. Two-step keeps working through a rotation; everyone signs in again once. Before, changing it locked out everyone with two-step. The procedure is `docs/guides/auth-secret-rotation.md`.

### Changed

- The test copy says it's a whole copy, not only SRI's test side: the banner reads **Estás en la copia de pruebas de tu empresa** and names what stays in it (clients, products, inventory, orders, documents), the stripe reads **Copia de pruebas · SRI de pruebas**, and the **Producción** / **Pruebas** switch explains each side when hovered. The user guide's go-live page has a section on the two copies: what each has of its own, what they share, and when data moves between them.

- The super admin can tick **Recordar este dispositivo por 1 día** on the code page (ADR-081): that browser skips the code for a day from it, never renewed by use. Every other account keeps the 30 days. Before, the super admin was asked for the code at every sign-in.

### Fixed

- A company's idle timeout (**Empresa → Sesiones**) applied only after its user had used the switcher: a session opened by signing in kept no company, so the idle check used the 30-minute default. The shell now stores on the session the company it works in (FR-USR-2).

- A tab left showing one company or side after another tab of the same session switched (the side is the session's) could act on the side it wasn't showing, as issuing a real invoice from a page that said Pruebas (ADR-084). The tab now shows **Cambiaste de empresa en otra pestaña** with **Actualizar** and sends nothing, keeping what was typed; the server refuses what gets past.

## [1.5.1] - 2026-12-28

### Fixed

- A page opened before a release, sent after it, failed with Next's `UnrecognizedActionError` (its server action is gone from the new build). Every form through `useFormAction` now says so instead: "Hay una nueva versión de Comprobify", that nothing was saved, and **Actualizar**, never reloading by itself, so what was typed stays. Sentry leaves the error out. The image also sets Next's deployment id to the commit (`NEXT_DEPLOYMENT_ID`), so a navigation across a release reloads the page instead of mixing builds.

## [1.5.0] - 2026-12-28

### Added

- **Cambiar contraseña** in **Mi cuenta**: the current password, then the new one twice. Every other session is signed out and remembered devices ask for the code again; this session stays, with its company. Five wrong current passwords in 15 minutes wait (`password-change:user`, FR-USR-4). An account brought from the previous system moves off its old hash this way too.

### Removed

- `pnpm import:legacy`, the import from the previous system (ADR-080). It brought production's company on 2026-12-17, and nothing is left to import; `v1.4.0` is the last release with it. The `LEGACY_*` variables go with it. `pnpm import:sri-invoice` stays, now in `packages/core/src/sri-import/` with its own guide (`docs/guides/sri-invoice-import.md`), and so does sign-in's check of the previous system's password hashes.

### Changed

- Dependency updates: pg-boss 12.42, and the routine group (eslint, typescript-eslint, prettier, Sentry 11.27, next-intl 4.17.3, lucide-react, tsx and others).

### Security

- node-forge 1.5.0 (GHSA-9qhm-wq3j-j774 and three more): the host-name check of `forge.http`, chain verification, CA store restrictions and re-encoded certificates. None reaches Comprobify, which only reads P12 files, converts certificates and signs, but the signer stays on a fixed release.

## [1.4.0] - 2026-12-28

### Added

- Keeping modules through a plan change (ADR-078): the change lists what the new plan lacks that can be kept as an add-on, with its price, and the API comes ticked, so leaving an Integración plan no longer stops a company's systems. A change paid now adds them when verified; one at the period end starts them with the new plan, and its renewal charges them.
- A price published today that no company pays yet can be replaced by another for the same day (ADR-079), so `pnpm catalog:apply` can be run again after changing a price, and a typo fixed. The replaced price stays in the history as `REPLACED`; once a company pays for the thing, `PRICE_DATE_TAKEN` still refuses.
- The launch catalog (ADR-077): the plans, their modules and limits, and every price in `packages/core/src/platform/launch-catalog.ts`, applied to a database by `pnpm catalog:apply --super-admin <email>` through the platform area's own functions, as a dry run unless `--commit`. Every SRI document type is in every plan; Gratis 15 documents, Emprende $6.90, Negocio $19.90, Empresa $44.90 (with the API and the AI connection), Integración $12.90 / $24.90 / $69.90; add-ons from $2.90, an extra user $3.
- The legal texts are published by the super admin (ADR-076): the repo's text is a draft, which the migrate step keeps up to date, and **Administración → Documentos legales** shows it and publishes it as the next version, recorded in the platform log. Companies and the public site see published versions only. The versions the migrate step used to publish fold into one draft per text, numbered after the last one a company accepted: version 1 in production.
- The privacy policy and the terms on the public site, at `/privacy` and `/terms`, linked from the footer and listed in the sitemap (ADR-076). Each shows its current published version, filled with the operator's details, and answers once one is published and those details are set, whether or not companies accept the texts yet; the data processing agreement stays in the app.

- API keys and the **Integraciones** page (ADR-068), for owners and admins (a new `api_keys.manage` permission). A key is shown once and stored as a SHA-256 hash; a test key (`cpk_test_`) acts on the test copy, a live one (`cpk_live_`) on the real company once it has gone live. Its permissions come from presets (read only, issue documents, everything the API allows) or a chosen list, never more than its creator has; it can be limited to issue points and given a last day. Revoking takes effect on the next request; revoked keys stay listed with who revoked them. Creating and revoking are in the activity log. Behind the `API_KEYS` feature and `API_KEYS_MAX`: the API module is still coming soon, so only an exception from the operator turns it on. Keys are used by the read API below.

- The read API (ADR-067, ADR-071), with those keys:
  - **Endpoints:** `GET /v1/me` (the company, the key and its issue points), `/v1/documents` (by type, status, issue point and dates; one by id or by an access key it has or had), `/v1/clients` and `/v1/products` (one by id, or by identification or code). It is served as JSON, with money as decimal strings.
  - **Behaviour:**
    - errors are RFC 7807 problems with the core error's code;
    - lists page by cursor, up to 100 rows at a time;
    - requests are limited per company and per key each minute (the plan's `API_RATE_LIMIT`, 60 when unset), with `RateLimit-*` headers and a 429 past the limit;
    - the API never reads a cookie, and checks the `API_ACCESS` feature;
    - `GET /v1/openapi.json` describes it, built from the same schemas the endpoints parse and answer with.
  - **Its own host:** with `API_URL` set (`api.comprobify.com`), that host answers only `/v1`, and no other host does.
  - **Logging and counts:** each request is one `api.request` log line, with no key, body or query. **Integraciones** shows each key's requests over the last 30 days, kept 2 years.
- Issuing through the API (ADR-072):
  - **Issuing:** `POST /v1/invoices`, `POST /v1/credit-notes` and `POST /v1/delivery-guides` answer `202` with the document, already numbered, signed and queued for SRI. The buyer can be sent as data: it is matched to the client by identification, kept current or made, as the invoice form does. The issue point can be given by code, or left out when the key has only one. A guía's transport is in the document's answer. The Integración plans now include Guías de remisión, as they will each document type the app issues.
  - **On a document:** `POST /v1/documents/{id}/void`, `POST /v1/documents/{id}/email`, the RIDE (`…/ride`) and the XML (`…/xml`).
  - **Idempotency:** the same `Idempotency-Key` returns the same answer for 24 hours, and returns the same document for as long as it exists; a key reused with another request is a 409.
  - **Catalogues:** `GET /v1/catalogs/…` lists SRI's IVA rates, payment methods, identification types and document types, with their names.
  - **Activity log:** it names the key that acted, «La clave "ERP Bodega" (creada por Ana)».
- Outbound webhooks (ADR-069, ADR-073), on **Integraciones** for owners and admins (a new `webhooks.manage` permission):
  - **Events:** `document.authorized`, `document.not_authorized`, `document.returned`, `document.voided`, `document.reissued`, `document.email_delivered`, `document.email_bounced` and `batch.completed`. Each is written in the transaction of the change it reports, and carries a summary of the document (id, type, number, access key, status, date, total, external reference), never the buyer or the lines.
  - **Signed** the Standard Webhooks way (`webhook-id`, `webhook-timestamp`, `webhook-signature`), with a `whsec_` secret shown once and kept encrypted. Changing it keeps the old one signing for 24 hours.
  - **Sending:** only to public HTTPS addresses on port 443. The host is resolved once, every address checked, and the connection made to the checked one; no redirects. A receiver has 10 seconds to answer with a `2xx`.
  - **Retries:** after 1 minute, 5, 30, 2 hours, 6 and 12, then failed. After three days of failures the endpoint is switched off, and owners and admins get a new **Webhook desactivado** notice, in the app and by email.
  - **Each endpoint's page:** send a test event, edit, change the secret, switch off or on, remove, and its deliveries with each try's outcome and a resend (the same event id). Kept 30 days.
  - **Activity log:** creating, changing, changing the secret, switching off or on and removing are in it; an endpoint is named by its description or host.
  - **For operators:** a restored copy of real data sets `WEBHOOKS_DISABLED=true`, and the worker then sends nothing. Certificate key rotation re-encrypts the secrets too. Behind the `WEBHOOKS` feature and `WEBHOOK_ENDPOINTS_MAX`, coming soon like the rest of the API module.
- The MCP server, so AI assistants (Claude, ChatGPT and others) can work with Comprobify as the person who connected them (ADR-070, ADR-074):
  - **Connecting:** the assistant sends the person to Comprobify to sign in (two-step verification included), choose the company (test or production) and authorize it to **Consultar**, or to **Consultar y realizar operaciones** when the plan allows. Comprobify is the OAuth server: assistants register themselves or publish a client ID metadata document, and get a one-hour token bound to the MCP server and that company, renewed for 30 days.
  - **Reading:** who and where, documents (with SRI's status and messages), clients, products, the dashboard, receivables aging and stock, with the person's own permissions.
  - **Operating:** issuing an invoice, voiding a document, recording a payment received and adjusting stock. Each is a preview first; only a confirmation within 10 minutes runs it, once, exactly as previewed.
  - **Seeing and stopping them:** **Asistentes conectados** in the account lists a person's own; owners and admins see every member's on **Integraciones** (a new `assistants.manage` permission). Disconnecting one, removing the member, or a plan without the module stops it at its next request.
  - **Activity log:** connecting and disconnecting are in it, and what an assistant does reads «Ana Dueña, mediante Claude, …».
  - Behind the **Asistentes IA** module (`MCP_READ`, `MCP_WRITE`), still coming soon, so only an exception from the operator turns it on. At `/mcp` on the API's host, or the app's until it has one.
- The landing shows **API y webhooks** and **Asistentes de IA** among the modules once each is on sale (in a published plan or sold as an add-on), and its footer links to the API's documentation.
- The API's documentation on docs.comprobify.com, under `/api/` (ADR-075):
  - **In Spanish:** getting started, authentication and key permissions, issuing with worked examples and the document statuses, limits and idempotency, webhooks (the events, verifying the signature in Node.js, retries), and connecting an AI assistant (the MCP address, its tools, the preview and confirmation).
  - **The reference:** every endpoint, drawn from a copy of the OpenAPI document that a test holds to the API, so it can't drift; `pnpm docs:openapi` rewrites it.
  - **Errors:** a page for each error code a client meets, at the address each problem's `type` links to, with what happened and what to do.
  - **The user guide:** pages for **Integraciones** and **Asistentes conectados**.
- - The release at the foot of the menu (`Versión 1.3.0`), in the app and the platform area. It comes from the root `package.json`, which the release PR now bumps beside the changelog; the production workflow refuses a tag that doesn't match it. Open pages ask `/api/version` every 5 minutes, and when the tab comes back, and after a release offer to reload: a notice with **Actualizar** that stays until closed, never a reload by itself, which could lose a half-filled form. A deploy that isn't a release changes nothing there. The check reads no session, so it never keeps one alive (FR-USR-2).
- The test copy is marked on every screen: a yellow stripe at the top that never scrolls away (**Ambiente de pruebas**), and **[Pruebas]** at the start of the tab's title, so it can't be mistaken for the real company in another tab (FR-ONB-6). A real company on a local or staging deployment, whose documents also go to SRI's test side, gets the same marks with the environment's name.

### Changed

- The public API and the MCP server answer on `api.comprobify.com` (ADR-067, ADR-071): production's `hostnames` include it, and the docs site and the OpenAPI document give `https://api.comprobify.com/v1` and `/mcp`. With `API_URL` set, the app host no longer answers them. Nobody called the API on the app host yet, so nothing moves.
- The **Asistentes IA** module is now **Conexión con IA** (AI connection): the company connects its own assistant, such as Claude or ChatGPT; Comprobify provides none. Migration 0092 renames it where the super admin hadn't; the docs site and the app's texts follow. "Asistentes conectados" in the account keeps its name.
- The legal texts, still drafts, describe the integrations without "cuando estén disponibles": what they say depends on the company's plan including them or the company using them.

### Fixed

- The activity log said "marcó como anulada la factura" for any voided document; it now says the document, with its type beside its number («Nota de crédito 001-001-000000001»), since a factura and its nota de crédito can share a number. Voids recorded before this keep their number alone.
- Creating and revoking an API key in the activity log now name the key and its first characters («ERP Bodega (cpk_test_Q1r…)»).
- An issue point that doesn't issue a document type said "no emite facturas" whatever the type; it now says the type isn't on for the point and where to turn it on. Through the API the error carries the type, and `GET /v1/me` lists each issue point's document types.
- The API answers a value that isn't a Comprobify key (`Authorization: Bearer hola`) by saying so, instead of "unknown, revoked or expired", which stays for a well-formed key. An issue point named in the body that doesn't exist is now `422`, not `404`: the URL exists, the request is wrong.
- Turning a document type off for an issue point only hid it from the forms: the API, or anything else not going through them, could still issue it. Issuing now refuses a type that is off, and turning it back on goes on with its numbering.

## [1.3.1] - 2026-12-25

### Fixed

- The worker's job queue errors reached the logs as `err: {"type": "object"}`, with no message: pg-boss emits its failures as plain copies of the error, which the logger didn't read. It now keeps their message, stack and code (such as `EAI_AGAIN` when the database's name briefly fails to resolve), and still nothing else.
- Sentry kept the query string of outgoing calls in its breadcrumbs, beside the URL (`url.query`). The worker's errors now go through the same scrubber as the web's, and the scrubber drops those fields too.
- Sentry now names each error's release, the commit the image was built from, so an issue shows which deploy it happened in and whether it came back after a fix.

### Changed

- A hotfix now goes through a release branch made from the tag in production (`release/X.Y`), where CI, E2E included, tests exactly what will ship (`docs/guides/git-flow.md`).

## [1.3.0] - 2026-12-23

### Added

- Mailgun's delivery events reach the email log (ADR-066, FR-DOC-11): delivered, bounced (a permanent failure) and marked as spam, through a signed webhook at `/api/webhooks/mailgun`. Correos enviados shows them, and a document's page shows what became of its buyer's copy next to the buyer's email. Off until `MAILGUN_WEBHOOK_SIGNING_KEY` is set.
- **Correos enviados**, the company's email log, for owners and admins (a new `emails.read` permission, ADR-065): every email sent for the company (notices to members, invitations, the buyer's copy of a document, purchase orders) with its recipient, subject, content, attachments and how the provider answered, searchable and filtered by outcome, kind and dates, each shown as sent in a sandboxed frame. Single-use links are stored masked; the platform's own emails are not stored. Content is cleared after 90 days and rows deleted after 2 years. Each email carries its row's id to Mailgun, ready for the delivery webhook. The legal texts, still drafts, describe it.
- Retention for in-app notifications (180 days) and the activity log (account events 2 years, operations 7), deleted nightly by `retention.prune` through two database functions that refuse anything more recent (ADR-064). The legal texts, still drafts, say these periods, and name a guía's vehicle plate among the carrier's data.
- Search engines see the public pages properly (ADR-063): full canonical URLs, `hreflang` alternates for Spanish and English, `sitemap.xml` and `robots.txt`, and a share image for links on WhatsApp or LinkedIn. Every other page is `noindex`. The docs site publishes its own sitemap.
- Better Stack alerts on production's logs: the worker's heartbeat stopping, anything that needs a person (a failed job, documents overdue at SRI, stock drift, a failed billing day, card money, the database, a refused email), SRI unreachable, and bursts of refused sign-ins. `docs/guides/log-events.md` lists them, what each watches and how they're built.
- A DigitalOcean alert emails the owner when production's droplet disk stays at 80% or more for 30 minutes; the runbooks say how to free space, and list the database cluster's own disk, memory and CPU alerts.

### Changed

- The legal texts (Terms of Service, Privacy Policy, DPA), still drafts behind `AGREEMENTS_ENABLED`, now describe the system as built: billing and its cycle, the test copy, the ERP's data and the people it concerns, the logs as they are (no IP addresses), the cookies, a retention table, and the LOPDP rights in full. They also describe the planned API, webhooks and AI assistants. Catalog entries are no longer promised deletion: they are deactivated, and a person's data is anonymized on request. `docs/legal/review-notes.md` lists the changes, what the texts rely on in the code, and the open questions.

### Security

- The docs site's vite moves from 5.4.21 to 6.4.6: vite 4 to 6.4.5 let anyone reach a dev server exposed to the network run code (GHSA-p4f5-76q4-ffq7, critical, with eight lesser dev-server advisories). VitePress 1.6.4 asks for vite 5, which has no fixed release, and builds and serves on 6. The site is static files and its dev server is never exposed, but the alert was open. semver moves to 6.3.2 and 7.8.6 inside Next, past a slow parse of crafted version ranges (GHSA-rfgr-cjwv-66j6, moderate).

## [1.2.1] - 2026-12-18

### Fixed

- `v1.2.0` couldn't start: core now imports the log context from `@comprobify/config` at runtime, which it listed only as a development dependency, so the image, built with production dependencies only, stopped at migrate. Production stayed on `v1.1.0`. Config is now one of core's dependencies, and CI's Docker job loads core, db and config inside the image, so a missing one fails the pull request instead of the release.

## [1.2.0] - 2026-12-18

### Added

- One search follows an action through the logs: a job carries the trace of the request or job that queued it, and every line written inside a job carries `traceId`, `jobId`, `queue` and `tenantId` without any code passing them. Issuing an invoice, its send to SRI, the authorization and the buyer's email share one `traceId`. Sentry tags a worker's error with the same ids (ADR-062).
- Better Stack Uptime watches `https://app.comprobify.com/health` for `"status":"ok"` and alerts the owner when production stops answering.
- A catalog of log events: every line's `event` is one of the names in `LOG_EVENTS`, so a misspelt one fails the typecheck, and `docs/guides/log-events.md` tables them all with the Better Stack alerts worth setting. A test holds the table to the code. The database pool's error, the one line without an event, is `db.pool_error` (ADR-061).

### Changed

- The logs say what the system did: every call to SRI, Payphone and Mailgun is one line from its client (`sri.call`, `payphone.call`, `email.call`) with the operation, its outcome, the time it took and the host, and a warning when the service gave no answer; a refused attempt is `identity.rate_limited`, with the kind of limit and never the address or email. The routine `db.system_context` lines, which were most of the volume, move to `debug` (ADR-060).

## [1.1.0] - 2026-12-18

### Added

- **Mi cuenta** lets a person change their own name, which the menu, the member list and the activity log show. It was set once at sign-up or by an invitation and could never change, and an account brought from the previous system without one showed the start of its email (FR-USR-1).

### Changed

- Production is live for the operator's own company (`v1.0.0`, 2026-12-17): the previous system's company, accounts, invoices 001-001-000000035 and 000000036 and its certificate imported with every reconciliation check passing, then factura 000000037, issued with SRI's free system, read back from SRI. Sign-up stays closed (ADR-059). Staging was destroyed and its cluster deleted the same day (ADR-049, ADR-051).

### Fixed

- Better Stack's logging couldn't have worked: its client has no default address since `@logtail` 0.6, and refuses a source token without the source's ingesting host. `BETTERSTACK_INGESTING_HOST` now goes with `BETTERSTACK_SOURCE_TOKEN`, and web, worker and migrate refuse to start with one without the other (ADR-008).

### Security

- vite 8.4.4 in place of 8.3.5, which Sentry's Next.js package brings through `@sentry/cloudflare`: 8.3.0 to 8.3.6 let anyone reach a dev server exposed to the network run code (GHSA-p4f5-76q4-ffq7, critical). The app never starts vite's dev server, but the audit in CI fails on any high or critical finding in a production dependency (`docs/guides/git-flow.md`).

## [1.0.0] - 2026-12-17

### Fixed

- Taking Cortesía away from a company with no paid period left it on its plan for free, with no end: nothing would ever charge it or move it on. It now moves to Gratis and chooses and pays for its plan; with a paid period it keeps its plan and is charged from the period end. The operator can no longer give a paid plan to a company that neither pays nor has Cortesía, and the toast says what changed ("Cortesía activada", "Cortesía quitada: la empresa pasó a Gratis") instead of "Cobro guardado" (FR-PLAN-1b, ADR-011).
- A company that started paying after a price rise was announced was never told: the notice went only to those paying when it was published, and the Plan page showed today's price alone. The Plan page now shows the announced price for the plan, each add-on and the seat before paying, and a verified payment for one brings the same notice, once (FR-BILL-6, ADR-027).
- A plan change that waits for the renewal said only "Sin pago ahora: el cambio aplica el …, con la renovación". It now says which plan the company moves to, on which day, and what it pays from then on, at the prices of that day (FR-BILL-5, ADR-030).
- Amounts read in the person's language everywhere: $29,90 and $1.234,50 in Spanish, $29.90 in English. The Plan page, the notifications in the app and by email, the operator's emails, the buyer's and purchase order's emails, the activity log and the admin billing pages wrote a `$` before the raw amount. One module now sets the style for the whole system (`@comprobify/core/format`), and lint refuses a number format built anywhere else.
- The web built a new query builder, walking the whole schema, for every transaction, a tenth of its CPU; it now keeps one per database connection. The actor's subscription is read once a request, not twice (ADR-053).

- Pages slowed as a company grew, and slowed every other company with it: the row-level security policy had an `OR` Postgres can't use as an index condition, so a query that left the tenant to it read every company's rows, and ran its check once a row. The tenant policy is now a plain equality; system context switches to a new `comprobify_system` role for its transaction, which must be created on each cluster before deploying (`docs/deployment.md`; locally, `pnpm db:setup` creates it) (NFR-PERF-1, ADR-056).
- The receivables page loaded every authorized invoice into the web to work out the balances, 2.8 seconds at 50,000 on staging. Postgres now works them out, and the page reads the sums and the 50 rows it shows (FR-SAL-10, ADR-024).
- A page no longer writes to find that its session's start was already recorded.
- A payment's proofs sent together could list in either order.

- A day of SRI's silence sent one email per document: a company with 300 invoices waiting got 300. The 24-hour overdue notice is now one per company and pass, with the count and a link to the documents SRI still holds; one document still links to itself (FR-DOC-5, ADR-055).
- The mock SRI forgot on a restart what it had received, so on staging a deploy left documents waiting on it for good. The worker's mock now finds them in the database and answers for them (ADR-055).
- An email template whose placeholders change gets today's text as its next version on deploy, so a stale one is never sent (ADR-055).
- The web and the worker could ask Postgres for more connections than the cluster allows, so a large batch could get a user's page refused. Each process now has its own share, which together fit the smallest cluster's 22: `WEB_DATABASE_CONNECTIONS` (8) and `WORKER_DATABASE_CONNECTIONS` (9), with pg-boss's part inside them. A request waits up to 10 seconds for a free connection, then fails (ADR-054).
- A `docker compose` command run by hand on a droplet, such as the key rotation or the load test, gets the released image and limits: the deploy writes them to Compose's own `.env`, and the app's environment to `app.env` (ADR-048).
- The worker fetches the next job at once while a queue has a backlog. Each worker used to wait 2 seconds between jobs, which capped every queue at 2.5 jobs a second, about 9,000 invoices an hour (ADR-005).
- **Cuentas por cobrar** shows 50 open invoices at a time, most overdue first, with **Anterior** and **Siguiente**; the summary, the total and the CSV still count them all. Rendering every one took seconds at 10,000 and held up every other page (ADR-024, ADR-053).
- Receivables no longer loads each invoice's XML to work out balances, and keeps working past 65,535 invoices, where Postgres refused the query (ADR-024).
- node-forge 1.4.3, the signer's RSA library: it read keys of more than two primes as two-prime ones, and their signatures leaked a factor of the modulus (GHSA-w73w-hhm4-q25p, low; SRI certificates are two-prime).
- The Docs workflow publishes with the docs package's own pinned wrangler; wrangler-action's install failed in the pnpm workspace (ADR-051).
- A manual re-issue's timeline entry says it was manual; it always said "next day".
- The email editor: **Usar como borrador** now shows the restored text at once, the button is gone from the draft and the version in use (where it did nothing), and the draft badge and a note say it is unpublished and what publishing does.
- A company is shown by its razón social, not its nombre comercial, in the switcher, the platform and purchase orders (the nombre comercial stays beneath it on the order).
- A suspended or past-due company opening a form that issues documents (new invoice, credit note, guide, correction, bulk, invoicing an order) sees "You can't do this right now" instead of "Algo salió mal".
- `data-scroll-behavior="smooth"` on the page root, silencing Next's navigation warning.
- The bell and **Notificaciones** in the production company show only production's notices; the test copy still shows all, marked as such. "Marcar todas" touches only what is shown (FR-NOT-1).
- A "Se autorizaron N documentos" notice always opens the Comprobantes list, including ones made before, instead of the first invoice (FR-NOT-2).
- Toasts now appear at the top centre with a close button, so they no longer cover a form's buttons at the bottom right (FR-UX-2).
- **Plan → Límites** reads "5 de 5 + 1 de tus paquetes" instead of "6 de 5" when documents came from a pack (FR-BILL-7).
- A field that is too short says "Escribe al menos N caracteres." instead of "Revisa este valor." (FR-UX-2).
- The report CSV files are named in the language of the screen (`reporte-ventas-…` / `report-sales-…`), like the clients and products downloads (FR-REP-2).
- Switching company, or between Pruebas and Producción, while on a record's page (an invoice, an order, a batch, a product's stock) goes to that list instead of "Página no encontrada", and the 404 page's **Volver al panel** opens the dashboard, not the public landing page (FR-USR-5).
- The grouped "Se autorizaron N documentos" notice opens the Comprobantes list once it counts more than one document, instead of the first invoice (FR-NOT-2).
- Closing a dialog with its Cancel button forgets the last error, as closing it with Esc already did, so a refusal is no longer still there when the dialog is opened again.
- The Cobros card of an invoice shows its total, collected and balance as rows, with the balance in bold, and each payment's value on the right of its row beside the void button, instead of tiles that left the balance alone and pushed the value onto a second line (FR-SAL-10).
- Saving an invoice as a template no longer opens the invoice's own confirmation: a dialog's submit, rendered in a portal, bubbled to the form it sat inside. Dialogs and forms built on the shared form handlers now stop their submit there.
- A product's opening balance can be set in a second warehouse after the first has its own: the warehouse choice stays on the dialog, lists the warehouses that have not moved, and no longer keeps pointing at the one already set.
- A CSV opened in Excel with the wrong delimiter and saved again, which holds each line as one quoted cell, is read as the lines inside instead of failing with "the file needs the columns…".
- An import file saved by Excel for Mac as tab-delimited text or "CSV (Macintosh)" is read as Mac Roman, so accents are kept (it was read as Windows-1252, turning ú into œ and é into Ž). The downloaded templates now start with the same byte order mark as the exports, so Excel shows their accents correctly instead of "l√≠nea".
- A file saved from Excel as tab-delimited text, or as UTF-16 "Unicode Text", imports instead of failing with "missing header": the delimiter is read from the header (`;`, `,` or tab) and the encoding from the file (UTF-8, UTF-16 or Windows-1252). A tab file takes a decimal comma or point.
- A CSV saved from Spanish Excel as plain "CSV" (Windows-1252) is read correctly on import: accents in names no longer become replacement characters ("Az�car"). A UTF-8 file is read as before.
- A line field that is missing or refused on the invoice form is shown in red with its message under the field, not only in the banner at the bottom.
- The admin sidebar has one link to the account (Mi cuenta). The "back to the app" arrow is gone: for an operator with no company it only came back to the admin area.
- The invoice form says which line and field is missing or refused ("Falta el código de la línea 1", or "Línea 1: código" for a refusal from core), moves to the field, and keeps the error on the form after the confirmation box is closed.
- The admin sidebar has a link to Mi cuenta, so an operator with no company can reach it to set one up.
- Actividad shows an operator who acted on a company (verifying a payment) as "Comprobify" instead of their name, unless they belong to that company.
- The go-live form shows the real company's current next numbers instead of 1, so numbers set earlier are kept (ADR-039).
- Actividad, viewed from the test copy, now includes the changes made to the company itself (accepting the legal texts, tax data, plan), which are recorded on the real company and were missing there (FR-NOT-4).
- Asking for a new password reset link cancels the ones not used yet, so only the latest email works (FR-ONB-7).
- Opening a password reset link that was already used or has expired now says so, instead of showing the form (FR-ONB-7).
- An email verification link can no longer be used twice: once the account is verified it is refused, instead of verifying and signing the person in again (FR-ONB-1).
- The confirm dialog wraps a long button label, so "Cerrar sesión en todos los dispositivos" no longer scrolls sideways.
- A renewal paid before its period starts no longer applies what was due at the end straight away: the company keeps the plan it paid for until then, and the daily job moves it on that day (ADR-035).
- A paid plan started while the operator's removal of an add-on is still pending no longer charges that add-on, and the add-on goes as soon as the first payment is verified, instead of staying free until its old date (ADR-030).
- The RIDE draws a line under the last payment row (FR-DOC-10, ADR-015).
- A RIMPE negocio popular company can issue invoices: its legend, `CONTRIBUYENTE NEGOCIO POPULAR - RÉGIMEN RIMPE`, is added to the bundled factura XSD's pattern, which SRI publishes with the emprendedor legend only (ADR-013).
- Milestone 3's gate passed: an invoice authorized by SRI's test environment with a real certificate.
- The SRI schemas live in the repo as the files SRI publishes (`packages/core/assets/xsd/`), with a test that holds the embedded copies to them; the nota de crédito XSD is there for Milestone 4 (ADR-013).
- Credit notes can be created and corrected: from an authorized invoice of an identified buyer, each line held to what its invoice line has left in quantity and amount, with the invoice locked so two at once can't overspend it. A credit note SRI returned releases its share until corrected. Enabled per issue point with the Notas de crédito module (FR-SAL-8, FR-DOC-9, ADR-016).
- Credit note screens and RIDE: an invoice that SRI authorized offers "Nota de crédito", which opens a form listing each line with what is left to credit (a line can't go over it, said before sending); the credit note's page shows "Modifies" and the invoice lists its notes, with their status. A returned credit note is corrected on the same form. `issuingOptions` takes the document type; `allowed.credit` and `creditNoteDraft` feed the screens. The RIDE reads a nota de crédito from its authorized XML (the document it modifies and the reason, no payments), and the buyer's email job now covers it (FR-DOC-9, FR-DOC-10, FR-DOC-12).
- Guía de remisión builder: `buildGuiaRemision` writes XSD 1.1.0's elements in order (departure address, carrier and plate, transport dates, recipients each with an optional supporting document and their goods, with no prices or taxes), and `guiaDateProblem` holds the dates to SRI's rule (start not before the issue date, error 82; end not before the start). It signs and validates like the other types (FR-SAL-9).
- Guías de remisión can be created and corrected, from an invoice (its buyer, goods and supporting document fill the form) or on their own: carrier, plate, transport dates, departure address and recipients with their goods. Dates are held to SRI's rule before signing, a guía is corrected rather than re-issued, it consumes quota and needs the Guías de remisión module (now available). The detail page shows the transport and links both ways with its invoice, and the RIDE draws the guía from its authorized XML. A guía is dated by its transport start, which is what SRI checks its access key against. The form searches clients, products and authorized invoices (picking an invoice fills the recipient) (ADR-017, FR-SAL-9, FR-DOC-10, FR-DOC-12).
- The nota de crédito builder: the XML of schema 1.1.0 with the original's number and date and the reason, rounded like the factura, signed and re-dated like it. The factura's header and tax blocks moved to a shared module (FR-SAL-8, ADR-013).
- A credit note line is a return (quantity at a price) or an amount (a discount or adjustment, written as quantity 1): an amount holds the invoice line's value but not its quantity, so a price credit no longer uses up the units that can still come back (migration 0036, FR-SAL-8, ADR-016).
- A document can come from another: a credit note from its invoice, a guía optionally from one. `documents.related_document_id` has a composite foreign key (so it can't cross companies), is required for a credit note and refused for a factura, and never changes. The document detail returns the origin and what came from it (FR-SAL-8, FR-SAL-9).
- A registry of the document types SRI's engine issues (factura, nota de crédito, guía de remisión): XSD validation, the re-issue check and the buyer's email read it. The nota de crédito and guía schemas are embedded and validate; the RIMPE legend widening covers all three (FR-DOC-1, ADR-013).
- `OPERATOR_RUC` is required in production: Ficha v2.34's Anexo 26 makes "RUC Proveedor" mandatory on every invoice (ADR-013).
- Onboarding asks for the tax regime, so a RIMPE company's first invoice carries its legend; it stays editable in Configuración (FR-ONB-2).

### Security

- Pages now run only the scripts they were sent with: each response carries a new nonce, and the Content-Security-Policy refuses any script without it, or not loaded by one that has it. Payphone's card widget still loads what it needs. A script slipped into a page no longer runs (PRD 9.3, ADR-058, security review finding 4).
- node-forge 1.4.4, the signer's RSA library: 1.4.3 read multi-prime RSA keys as two-prime ones (GHSA-w73w-hhm4-q25p, low).
- ws 8.23.0 for the docs site's deploy tool (GHSA-37g9-w4hg-h9qr, high), and cross-spawn 7.1.2 for eslint (GHSA-ghv9-86vm-4v8m, critical on Windows); neither reaches the app.
- minimatch 11.0.10 in place of 11.0.5, which Sentry's bundler plugin brought through glob: it compiled long wildcard patterns in quadratic time (GHSA-cf2h-pxjq-68xw, high), and a `__proto__` key could skew its matcher cache (GHSA-3924-r96c-gp9w, low).
- Every response carries security headers: no page can be framed by another site, plus `nosniff`, a Referrer-Policy, a Permissions-Policy and HSTS; `X-Powered-By` is gone (PRD 9.3).
- CSV downloads write a value that starts like a formula (`=`, `+`, `-`, `@`) as text, so a name such as `=HYPERLINK(…)` can't run in Excel; importing the file back reads it as it was.
- The sign-in's return path refuses tabs and line breaks.

### Added

- `pnpm import:sri-invoice`: a factura the company issued outside Comprobify, such as with SRI's free system, read back from SRI by its access key and kept as authorized history, with its client, its payment, and the issue point's next number moved past it. A dry run unless `--commit` (ADR-049, `docs/guides/legacy-import.md`).
- Sign-up can be closed (`SIGN_UP_OPEN=false`): core refuses a new account, the register page says sign-up is closed, and the public pages hide the prices and every sign-up link. Invitations still work. Production must state the setting, so production can go live for the operator's own company before the prices and legal texts are final (ADR-059).
- A Payphone test-card payment on staging under the nonce script policy: the widget loaded and the payment was approved. The full run had passed locally before the policy. Both are recorded in `docs/guides/payphone-test-card.md` (FR-BILL-3, ADR-033, ADR-058).
- The first restore drill, on staging, recorded in `docs/guides/backups-and-restore.md`: a 6-minute fork with matching figures and the app's checks passed. After the cutover the drill forks production, since the staging cluster is gone (PRD 9.4).
- Runbooks for the operator (`docs/runbooks/`): SRI down, overdue authorizations, failed jobs, payment review, a card payment not applied, certificate expiry, stock drift, and running a production copy safely; each says what you see, what's happening, what to do and when to escalate, and the index has the shared steps to reach the logs, the droplet and the database (PRD section 13).
- The user guide, in Spanish, at docs.comprobify.com/guia: first steps, the company's settings, going to production, invoicing, credit notes, guías and voids, SRI statuses and frequent questions, bulk invoicing, products and clients, inventory, purchasing, sales and collections, reports, users and roles, plan and payments, notifications. The app's sidebar has an **Ayuda** button beside **Mi cuenta** that opens it in a new tab. The docs site leads to it, with search and the app's colours (ADR-057).
- Every password field shows what was typed with an eye button, the certificate's password too: sign-in, registration, password reset, invitations, two-factor and the certificate in onboarding and settings (`PasswordInput`).
- `pnpm perf`: the Milestone 10 load test, run from the worker's image on staging. `seed` builds a large company's history, `pages` times the list and detail pages under concurrent users beside invoice creation (NFR-PERF-1), `bulk` times another company's invoices beside a 10,000-invoice batch (NFR-PERF-3), and `signing` measures signing on the droplet. It refuses production and a real SRI (ADR-053, `docs/guides/load-test.md`).
- `docs/security-review.md`: the Milestone 10 security review, each finding with its severity and what was done, and what was checked and found sound.
- `docs/guides/backups-and-restore.md`: what is backed up and for how long, the settings that keep a restored copy from reaching buyers, payments or SRI, the quarterly restore drill on staging with its log, restoring production (and moving the sequentials past what SRI already holds), and pg-boss's index rebuilds.
- The migrate step rebuilds pg-boss's bloated indexes as the owner on every deploy, and the worker logs pg-boss's warnings (`jobs.warning`), which went unheard before (ADR-005).
- Sentry in the browser: errors on any screen are reported, with the DSN read from the server when the page loads, so one image still serves every environment (ADR-008).
- `CERT_ENCRYPTION_KEY` can be rotated without a pause in signing: stored keys name the key that wrote them (`v2:<key id>:…`), `CERT_ENCRYPTION_KEY_PREVIOUS` is read during a rotation, and `rotate-cert-key` re-encrypts every stored key under the current one, a dry run unless `--commit`, all or none (PRD 9.3, ADR-052, `docs/guides/certificate-key-rotation.md`).
- Dependabot: weekly updates for pnpm packages, GitHub Actions and the image's base, each release 14 days old at least; minor and patch grouped, majors and the core libraries on their own. The Terraform providers and Caddy are updated by hand (`docs/guides/git-flow.md`).
- **docs.comprobify.com** again: a placeholder VitePress site (`apps/docs`, Spanish and English) until the public API brings its reference, published to Cloudflare Pages by `docs.yml`, and linked from the public header, footer and mobile menu as **Documentación** (ADR-051).
- A pull request template (`.github/pull_request_template.md`): why, what changes, how it was checked, screens, this repo's rules as a checklist, deploying and rollback.
- `docs/guides/git-flow.md`: branches, pull requests, releases, hotfixes and rollbacks, with the rulesets that protect `main` and the release tags (ADR-051).
- `pnpm import:legacy`: the owner's company from restored dumps of the previous system, with its accounts (old passwords keep working), certificate (re-encrypted), sequentials continuing exactly, authorized facturas and their XML, clients, products and templates, on Empresa, courtesy. It runs in one transaction, a dry run unless `--commit`, and prints a reconciliation of counts, sequentials and XML hashes; a failed check keeps nothing (ADR-049, PRD section 15).
- Staging and production deployment (ADR-048): Terraform for one droplet per environment (firewall to Cloudflare only, reserved IP, DNS, hardened cloud-init), the stack on it (`infra/deploy`: migrate, web, worker, Caddy), and the pipeline: staging from `main` after CI, production from a published Release, Terraform planned on pull requests and applied on `main`, each environment behind its own switch.
- `LANDING_URL`: the public pages on their own host (`comprobify.com`) and the app on `APP_URL` (`app.comprobify.com`), each path sent to its host.
- The stock valuation **as of a day**, such as 31 December: the ledger summed to the end of that day, on screen and in its CSV (ADR-046, FR-INV-5).
- **Importar un conteo** on Inventario: a CSV of counted quantities becomes adjustments in at the average or out, all with one reason, whole or not at all, and one `stock.counted` entry in the activity log (ADR-046, FR-INV-3).
- An optional `externalReference` on facturas, notas de crédito and guías: the caller's own reference, never sent to SRI, shown on the document and found by the Comprobantes search (NFR-ARCH-3).
- `pnpm bench:signing` measures building, XSD-checking and signing an invoice; the figures are in ADR-013 (about 4 ms an invoice, NFR-PERF-2).
- **Recordar este dispositivo por 30 días** on the two-step code page: that browser skips the code at sign-in (not the password), renewed each time; signing out everywhere, a password reset or turning the code off forgets every device, and the super admin is always asked (FR-USR-3, ADR-045).
- The idle timeout is the company's: Empresa → **Sesiones**, from 5 minutes to 8 hours, the same in its test copy; it was always 30 minutes before (FR-USR-2, ADR-045).
- Ownership transfer: on Usuarios the owner hands the company and its test copy to another active member, typing their email to confirm; the old owner stays as an admin, and the change is in the activity log (PRD section 3, ADR-044).
- **Restablecer la copia de pruebas** on Empresa, for the owner and admins: the test copy's documents, orders, stock and master data are deleted, the company's products, clients, providers and templates copied in again, and the numbering starts at 1, after typing the RUC. The deleting is one database function that refuses anything but a test copy, and the app role still has no `DELETE` grant (PRD glossary, FR-ONB-5, ADR-043).
- Several formas de pago on an order's invoice, from the same payment block as the direct invoice: the first takes what the others leave of the total (FR-SAL-3, ADR-022).
- A notice, in the app and by email, when the next-day re-issue leaves a document because today's date would move it into another month: **Documento por emitir de nuevo**, leading to the document to re-issue it (FR-DOC-6, FR-NOT-2, ADR-036).
- The platform's company list searches as you type, like every other list (FR-ADM-1).
- A yellow banner "Sistema local / de staging: no es producción" for a company in production on a system that isn't, and every email from such a system now starts with **[LOCAL]** or **[STAGING]** and says so in its first line, apart from the [PRUEBAS] of a test copy (FR-ONB-6).
- Comprobantes can be ordered by number, date, buyer, total or status from the column headers, with the filters kept (FR-DOC-12).
- The accountant's export can include each document's PDF (RIDE) beside its XML, ticked by default; a month over 1,000 documents asks to go without them (FR-REP-3).
- **Actividad** is in every member's sidebar: someone without audit permissions sees only what they did themselves, and those who read the log can narrow it to their own acts with **Solo mi actividad** (FR-NOT-4, ADR-041).
- Renewing the electronic signature: a **Firma electrónica** card on Empresa shows the one in force and its end date, and takes the renewed .p12 and its password. It must open, be valid today and carry the company's RUC; it replaces the old one in the company and its test copy together, the old row switched off, and the change is in the activity log. The expiry notice ("Tu firma electrónica vence pronto") leads there, and the reminders start again for the new signature (FR-ONB-3).
- A **Notificaciones** entry in the sidebar for every member, beside the bell's "Ver todas" (FR-NOT-1).
- Inviting a member can limit them to chosen issue points from the start: the invite dialog lists them, the pending invitation shows them, and accepting applies them in the company and its test copy. With none ticked the member uses all, as before (FR-ROLE-2, FR-USR-1).
- The back link on an invoice, a sale order and the pages under them (credit note, correction, guide, edit, invoice an order) returns to where the person came from: a batch, the pending list, receivables, the filtered list, or the invoice, instead of always the main list. It travels as `?back=` and only the app's own list and detail paths are accepted (FR-UX-2).
- The company's Actividad log has a second category, **Operaciones**, beside **Cuenta y configuración**: voids, stock adjustments, opening balances and their import, create, change, state and import of products, clients and providers, cancelled purchase and sale orders, invoiced sale orders, collections recorded and voided, bulk batches, and data downloads (the clients, products, stock valuation and report CSVs and the accountant's ZIP). A product keeps the before and after of each changed field; a client or provider only the names of the fields. Two permissions: `audit.read` (account) and `audit.operations.read`; the accountant reads operations only. Tabs on the page for those who can read both (FR-NOT-4, ADR-041).
- Starting numbers for a business coming from another provider: a "next invoice number" when creating the company, and a numbering card on Empresa for the company in use (the test copy's counters in Pruebas, the real company's in Producción). Forward only and logged (FR-ONB-5, ADR-039).
- The worker logs the outcome of each email (`sent`, `logged` or `skipped`), without the address, so a missing email can be traced.
- A logo card on Empresa: upload or replace the logo after onboarding, for the company and its test copy, on any plan; it prints on documents with the Marca module (FR-ONB-2, FR-PLAN-3).
- The public pages: a landing page, a pricing page built from the live plans and prices, and a support page with the operator's contact details, in Spanish and English, with their own header and footer. Editing a price in the platform area reaches the pricing page within 30 seconds, with an announced change shown as "El precio cambia a…". `SUPPORT_PHONE` (optional) adds a WhatsApp card (FR-UX-5).
- pnpm workspace with Turborepo, strict TypeScript, ESLint and Prettier.
- Lint rules for the core module boundaries (NFR-ARCH-1, NFR-ARCH-4, NFR-ARCH-5).
- `CLAUDE.md`, the stack ADRs and the first setup docs.
- Env validation per process, with `.env.example` kept in sync by a test.
- Allow-listed JSON logger with optional Betterstack shipping.
- Core kernel: actor context, `DomainError` and `Clock`.
- `pnpm db:setup`, `db:migrate` and `db:generate`, with separate owner and app roles (NFR-SEC-4).
- Fail-loud RLS functions and `app_enable_tenant_rls()` in the first migration (NFR-SEC-1).
- `createDatabase`, with `withTenant`, `withSystem` and a boot guard (NFR-SEC-2, NFR-SEC-4).
- RLS isolation and catalog integration tests on probe tables (NFR-SEC-5).
- pg-boss in its own schema, with a queue registry, transactional `enqueue` and schedules in Ecuador time (NFR-JOB-1, NFR-JOB-2, NFR-JOB-3).
- Worker app with the boot guard and a `system.heartbeat` job.
- `packages/ui` with the design system ported from `comprobify-web`, and a theme script that prevents the flash of the wrong theme.
- Web app: localized home, error and not-found pages in Spanish and English, `/health`, request ids and Sentry.
- One Docker image for web, worker and migrate, and a local Compose stack with Caddy.
- CI: lint, types, unit and integration tests, image build, dependency audit, and an E2E smoke test on `main`.
- `LOG_FORMAT` (`json` or `pretty`).
- Architecture, coding, testing, documentation and deployment docs.
- Accounts with Better Auth: sign-up, email verification (the link's `GET` never consumes it), sign-in, sign-out, sign out everywhere and password reset (FR-ONB-1, FR-ONB-7, FR-USR-2).
- Database sessions with a 30-minute idle timeout that only real activity extends, and a 7-day absolute lifetime (FR-USR-2).
- Rate limits per abuse vector, stored in Postgres (FR-USR-4).
- `email.send` job with Mailgun, logged instead of sent locally; daily `identity.prune` job.
- Tenancy model: organizations with their test twin, branches, issue points, warehouses and mirrored memberships, all under RLS (FR-ONB-4, FR-ONB-6a, NFR-SEC-1).
- A user context for identity lookups, and the organization switcher's checks (FR-USR-5, ADR-010).
- Roles and permissions in core, with the database CHECK generated from the same list (FR-ROLE-1).
- The ambiente rule for every deployment × mode cell (FR-ONB-6).
- Onboarding: RUC structure check, any CA's P12, the certificate checked against the RUC, the private key encrypted with AES-256-GCM, certificate and logo stored on the organization and its twin, and the user starting in the twin (FR-ONB-2 to FR-ONB-4).
- `CERT_ENCRYPTION_KEY`, and `pnpm test-certificate` for local testing.
- Forms keep what was typed after an error.
- The app shell: sidebar layout with the organization switcher and its Producción / Pruebas toggle (production only after go-live), the sandbox banner, the certificate banner at 30 days and on expiry, a skip link, and a mobile drawer (FR-USR-5, FR-UX-2).
- A dashboard placeholder; signing in and onboarding land there.
- Users page: invitations by email (the link's `GET` never uses it up), role changes, soft removal and issue-point restrictions, each applied to the organization and its twin. New users set their password on the invitation and start verified (FR-USR-1, FR-ROLE-1 to FR-ROLE-3).
- Two-step verification with an authenticator app (TOTP) and single-use backup codes, set up and turned off from the account page; an organization can require it of every member (FR-USR-3).
- The company activity log: append-only, recording organization, certificate and member changes, the two-step requirement, go-live and sign-ins, readable by Owner, Admin and Accountant (FR-NOT-4).
- Go-live: the Owner takes the real company to production, one way, from a page that explains what changes (FR-ONB-5).
- Legal documents: the Terms, Privacy Policy and DPA as versioned texts published from the repo by the migrate step, a personalized copy per company, and acceptance by the Owner recorded with its copy, IP address and browser. Off (`AGREEMENTS_ENABLED=false`) until the owner approves the texts; when on, go-live requires them (FR-ONB-8).
- `AGREEMENTS_ENABLED`, `OPERATOR_NAME`, `OPERATOR_RUC`, `OPERATOR_ADDRESS` and `SUPPORT_EMAIL`.
- An isolation sweep: every tenant table, found from the database catalog, holds rows for two companies and a twin, and none sees another's (Milestone 1 gate, NFR-SEC-1).
- The plan catalog: feature keys in code, and modules and plans as platform data that only system context can write, with the starting catalog seeded once by the migrate step (FR-PLAN-1, FR-PLAN-2, ADR-011).
- Subscriptions: each company and its twin hold a plan, paid or complimentary, with add-on modules, Personalizado's limits and price, and per-company overrides, all under RLS. New companies start on Gratis, and the migrate step puts existing ones on it (FR-PLAN-1a, FR-PLAN-1b, FR-ONB-6a).
- Entitlements resolved once per request into the actor context, with `requireFeature` and `requireWithinLimit` in the kernel. Invitations respect the plan's users, counting pending invitations, and accepting rechecks it; the logo is used on documents only with the Marca module (FR-PLAN-3, FR-PLAN-4, FR-USR-1).
- The plan page: the company's plan, its modules (coming soon, add-ons, dated removals) and each limit with its usage. Menu items and pages can be hidden or locked by feature, and the users page says when the plan has no seats left (FR-PLAN-4).
- The platform area at `/admin`, for super admins with two-step verification: every company with its plan, and per company the plan, add-on modules (removed at the next month), Personalizado's limits and negotiated price, complimentary with a reason, and overrides, each mirrored in the twin and recorded in the company's activity log (FR-ADM-1, FR-PLAN-1a, FR-PLAN-1b, ADR-010).
- `pnpm super-admin <email>` to set the flag.
- Every screen rebuilt on shared blocks ported from the earlier web app: page header, stack tables that become cards on phones, section cards, form and confirm dialogs, toasts, toned badges, empty states, styled selects and marked required fields. Removing members, revoking invitations and the admin's changes now ask first; the account page sits in the app shell, onboarding and the no-company account in a standalone shell, and the admin area has its own sidebar. Every page has its own title (FR-UX-2, FR-UX-3).
- axe accessibility checks on every screen the E2E flow reaches, in light and dark, and screenshots on request. Fixes they found: contrast of the sidebar avatar and role tag, banner text, red buttons and neutral badges; the organization switcher's name; titles on every page.
- Plan and module editors in the platform area: names, status (moving forward only), whether a plan is bought from the app, a module's feature keys, a plan's modules and limits. Additions are immediate; removals and lower limits are dated 30 days ahead and reach each company at its next month. Every change is recorded in a new platform activity log. A super admin with no company lands in the platform area (FR-ADM-3).
- A separate `comprobify_erp_e2e` database for the E2E tests and the Docker stack, migrated before each run, so test data stays out of the one used with `pnpm dev`; `E2E_DATABASE_URL` and `E2E_MIGRATION_DATABASE_URL`.
- `pnpm db:reset <local|test|e2e|all>` to drop, recreate and migrate a local database.
- The Milestone 2 gate: switching a module, an exception or a limit for one company changes its screens and what core allows, in it and its twin, while another company on the same plan is untouched (E2E and integration).
- Decimal arithmetic with `decimal.js` and the rounding rules for SRI amounts, and the Ficha Técnica's catalogues (document types, identification types, taxes, IVA rates, payment methods, time units) as typed lists with labels in Spanish and English (ADR-012).
- Clients and products: list, search, create, edit and deactivate, behind the `CLIENTS` and `CATALOG` features and their permissions (a new `clients.read`). Cédulas are checked by their check digit and RUCs by structure; prices keep six decimals; products carry today's IVA rates and up to three additional details (FR-MD-1, FR-MD-2).
- The Empresa page: tax data (accounting, contribuyente especial, agente de retención, RIMPE regime), branches and issue points within the plan's limits, the document types each issue point issues (needing their feature), and pausing an issue point, all mirrored in the test copy and recorded in the activity log. Go-live takes the real company's starting numbers; sequences only move forward (FR-ONB-3, FR-ONB-5, FR-PLAN-3).
- The document core: documents with their lines, payments and timeline, the status machine enforced by a trigger generated from its TypeScript definition, an immutability trigger, sequentials taken under a row lock, and the 49-digit access key with its Module 11 check digit (FR-DOC-3, FR-DOC-13).
- The factura XML builder in the XSD's element order, validation with `xmllint` against the embedded factura XSD 2.1.0 before signing, and the XAdES-BES signer, verified in tests by a real C14N implementation (ADR-013, SRI rules 8 and 13).
- Creating an invoice in one transaction: idempotency keys, the live-company, issue point and certificate checks, the document quota (never in the twin), the consumidor final cap, payments that add up, the XML signed after XSD validation, and the `sri.send` job enqueued with it (FR-DOC-2, FR-DOC-9).
- The SRI client for reception, authorization and Consulta de validez, with codes 43 and 70 read as received and only transport errors thrown; a mock SRI that answers like SRI (RECIBIDA, DEVUELTA, 43, 45, 70, scripted failures) for tests and `SRI_MOCK_MODE` (ADR-014).
- Sending to SRI from the worker: the send, authorize, deadline and overdue jobs on FR-DOC-4's calendar in Ecuador time, retrying transport errors only, with every transition and SRI answer on the document's timeline. `SRI_TEST_URL`, `SRI_PRODUCTION_URL` and `SRI_TIMEOUT_MS`; the mock is on by default locally and always in CI and the stack (FR-DOC-4, FR-DOC-5).
- The next-day re-issue: yesterday's `SEND_FAILED` documents are re-checked with SRI and, if SRI still lacks them, rebuilt from their own XML with today's date, a new key and the same sequential, validated, signed and sent, with the old key, date and XML kept in `document_reissues`. Never across a month. Each re-issue is signed with the company's own certificate; the worker now needs `CERT_ENCRYPTION_KEY` to decrypt that company's stored private key (FR-DOC-6).
- `pnpm db:reset` reads the owner URLs from `.env` as text instead of loading it as shell code, which failed on values like `EMAIL_FROM=Comprobify <address>`.
- The document page no longer runs several queries at once on one connection (pg's deprecation warning).
- `pnpm typecheck` and `pnpm test` now rerun a package when a workspace package it uses changes; Turbo used to replay a stale cached pass.
- Correcting a returned, rejected or unsent invoice as the same row and sequential, the same key on its issue day and a new one after; re-issuing by hand from D+2 after confirming the date; voiding only what SRI's Consulta de validez shows voided, never consumidor final, with an attestation fallback; old keys resolve to their document (FR-DOC-6, FR-DOC-7, FR-DOC-8).
- The RIDE: an A4 PDF with the access key's Code 128 barcode, read only from the authorized XML (totals as SRI authorized them, the RIMPE and agente de retención legends, Quito time), breaking long documents onto more pages. The buyer's copy: RIDE and authorized XML emailed on authorization from "`<company>` via Comprobify", once unless resent, marked as a test in SRI's test environment. Email can now carry attachments (FR-DOC-10, FR-DOC-11, ADR-015).
- The document screens: Comprobantes in the sidebar, with the list (filters by status, issue point, dates and search; pages), the invoice form (client and product search, keyboard line entry, decimal commas, exact live totals, payments that add up, a confirmation before issuing) and the detail (summary, lines, totals, payments, timeline, SRI's reasons, earlier keys, the RIDE and XML). `CONSUMER_FINAL_MAX_AMOUNT` (FR-DOC-2, FR-DOC-9, FR-DOC-12, FR-UX-4).
- Acting on documents from their screen: correct a returned, rejected or unsent invoice in the invoice form filled from it; re-issue an older unsent one after confirming today's date; void one SRI shows as voided, with the deadline and an attestation when SRI can't be asked; resend it to the buyer. A pending screen groups what isn't final. The web reads the SRI settings to check voids (FR-DOC-6 to FR-DOC-8, FR-DOC-11, FR-DOC-12).
- The invoice form edits the client's name, emails, phone and address, saved on the client with the invoice. The document page follows SRI's answer without a reload. Clearer wording when issuing and voiding.
- Email settings from the old system: `EMAIL_FROM_DOCUMENTS` for buyers' copies, `EMAIL_REDIRECT_TO` to send every email to one test address (refused in production), a banner on every staging email, and `EMAIL_PROVIDER` (`mailgun`, `log` locally, or `none` to send nothing, with no EMAILED event for what wasn't sent). Voiding a document older than SRI checks offers the attestation (ADR-014, ADR-015).
- Every call to SRI is recorded in `sri_exchanges`, including checks that changed nothing and transport errors with SRI's body. The document page shows its progress to authorization; the app has its favicon, teal in production and blue elsewhere; the additional information field says what it's for (FR-DOC-12, FR-DOC-13, ADR-014).
- Who answered each call to SRI, SRI or the mock, is recorded with the host. The history marks each step (done, stopped by SRI, failed to send) and labels what the simulator answered, and a document the mock authorized says it never reached SRI. Every signed version of a document is kept in `document_versions`. The history no longer copies SRI's raw answer, which stays in `sri_exchanges` (FR-DOC-7, FR-DOC-12, FR-DOC-13, ADR-014).
- Invoice templates: save the form's client, lines, payments and additional information under a name, load one into a new invoice, remove it; with the Branding module (`DOCUMENT_TEMPLATES`). The buyer's email follows the old app's layout: greeting, a table of the document's facts with its authorization number, the attachments, the issuer's name and RUC (FR-MD-5, FR-DOC-11).
- `AUTH_SECRET`, `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, `MAILGUN_REGION` and `EMAIL_FROM`.
- The inventory ledger: `stock_movements` (append-only) and `stock_levels` per product and warehouse, with weighted average cost kept as value over quantity, a row lock per level, and the company's negative-stock rule (block by default). `applyMovement` is the one way stock changes, in the caller's transaction (migration 0037, ADR-018, FR-INV-1, FR-INV-2, FR-INV-4, FR-INV-5, FR-INV-6).
- Stock adjustments with a reason, opening balances (only a level's first movement) and their CSV import, checked whole before anything is applied, in Spanish or English spreadsheets. A product can't stop tracking stock a warehouse still holds, and a service never tracks stock (migration 0038, FR-INV-3, FR-INV-6, ADR-018).
- Inventory screens: stock per product in one warehouse or all, a product's levels and movements with its adjustment and opening-balance dialogs, the opening-balance import with a downloadable template, and the valuation at average cost with a CSV export. The negative-stock rule is a switch in Empresa (FR-INV-2, FR-INV-3, FR-INV-4, FR-INV-5).
- Providers: the client's identity rules and payment terms, with their screen, behind the `PROVIDERS` feature (`purchasing.read` to see, `providers.manage` to change). Migration 0039 (FR-MD-3).
- Purchase orders: a number per company, catalogue lines at cost without IVA, drafts edited as revisions, and the status machine generated into the CHECK and trigger; list, form and detail screens behind the `PURCHASE_ORDERS` feature (`purchasing.read` to see, `purchasing.manage` to change). Migration 0040 (FR-PUR-1, FR-DOC-3, ADR-019).
- Receiving purchase orders: in parts or all at once, never more than is left. Goods that track stock enter the order's warehouse at its cost in the same transaction, and services are received without a movement. The order's status follows. Append-only receipts, a receive screen, and the receipt history on the order. Migration 0041 (FR-PUR-2, ADR-019).
- The purchase order as a PDF, shown on the order and emailed to the provider. Emailing a draft sends it, with the job enqueued in the same transaction; a sent order can be emailed again. Test companies' copies are marked as tests. The `purchasing.email` queue. Migration 0042 (FR-PUR-3, ADR-019).
- Milestone 5's gate passed: an opening balance, a receipt and an adjustment reflected in stock levels and cost, and the nightly check finds no drift (E2E). The owner's walkthrough of the check's log and the purchasing roles is left for the full review before cutover.
- Invoices move stock: their goods are held in the issue point's warehouse when they're created, under the negative-stock rule, and sold when SRI authorizes them. A correction holds its new lines instead, and a void brings back what the invoice's credit notes didn't. A credit note can return its goods to stock at the cost they left at, never more than was sold, and voiding it takes them out again. Product movements show reservations and link to their document. Migration 0043 (FR-SAL-2, FR-SAL-8, FR-INV-4, ADR-020).
- Sale orders: a number per company, catalogue lines at a price with discounts, rounded as an invoice is, and drafts or confirmed orders edited as revisions. Confirming holds the goods that track stock under the negative-stock rule and cancelling releases them; the status machine is generated into the CHECK and trigger. List, form and detail screens behind the `SALE_ORDERS` feature (`sales.read` to see, `sales.manage` to change), and the product's movements link to the order. Migration 0044 (FR-SAL-1, FR-SAL-2, FR-SAL-5, FR-DOC-3, ADR-021).
- Invoicing a sale order in parts: pick lines and quantities up to what is left, and a payment; the order's hold passes to the invoice in the same transaction as the document, the quota and the send job. The order is `INVOICED` once authorized invoices cover it, a failed invoice keeps its quantities and is corrected through the order, and a voided one gives its quantities and hold back. The order lists its invoices, and each invoice links to its order. Migration 0045 (FR-SAL-3, FR-SAL-4, FR-SAL-6, FR-SAL-7, ADR-022).
- Guías de remisión for a sale order go with its invoices: each invoice on the order offers one, the order lists the guías of its invoices, and a guía names its order through its invoice (FR-SAL-9, ADR-023).
- Receivables: payments recorded by hand on an authorized invoice (never more than is owed, voided with a reason instead of edited), the balance after authorized credit notes, a status of unpaid, partly paid or paid, and a due date from the invoice's longest plazo. The invoice's page shows its payments, and Cuentas por cobrar ages what is owed by days past due, as of today in Ecuador, by bucket and client. Migration 0046 (FR-SAL-10, ADR-024).
- Milestone 6's gate passed: 10 units invoiced 4 + 6 end `INVOICED` with stock right at every step, a rejected invoice is corrected through its order, and a void returns its quantities and the order's hold (E2E, and the drift check after the day). The owner's walkthrough is left for the full review before cutover.
- Bulk invoicing tables (`bulk_batches`, `bulk_batch_items`, migration 0047): a batch of invoices from sale orders or a CSV, items that are queued, created or failed with their reason, and triggers generated from the two status machines. A created item shows its document's status instead of a copy of it, and the batch's counts are read from its items (FR-BULK-1, FR-BULK-2, ADR-026).
- Bulk invoicing in core: a batch is started from confirmed sale orders, and the worker makes one invoice per item (`bulk.item`) through the same pipeline as a single invoice, keyed by the item so a retried job never invoices twice. A refusal such as `QUOTA_EXCEEDED` fails that item alone with its reason; failed items can be retried; a minutely sweep completes a batch once every invoice has its final answer from SRI (logged until notifications, Milestone 9). The worker now reads `OPERATOR_RUC` and `CONSUMER_FINAL_MAX_AMOUNT` (FR-BULK-1, FR-BULK-2, FR-BULK-3, ADR-026).
- Fair queuing for batches: a `bulk.feed` job hands waiting items to the worker a few at a time, one company in turn after another, within a room per company (50) and overall (150) counting invoices SRI has not finally answered, so a large batch cannot crowd out another company's single invoices. Items whose job was lost are queued again after 15 minutes (migration 0048; FR-BULK-4, NFR-PERF-3, ADR-026).
- Bulk invoicing screens: "Facturación masiva" lists the company's batches with their progress; a form starts one from the confirmed sale orders ticked on a page or from all that match a search, with the issue point and payment, asked first; the stack view follows a batch by itself with a progress bar, each item's status (queued, creating, sent to SRI, authorized, failed) and its order and invoice, and retries what failed. The platform area has a read-only queue page with each company's waiting and in-flight items against the caps (FR-BULK-1, FR-BULK-3, ADR-026).
- Milestone 7's gate passed (`pnpm test:bulk-gate`, on the mock SRI): a 1,000-order batch with its quota at 800 made 800 invoices and failed 200 with `QUOTA_EXCEEDED`, while another company's single invoices kept the same latency as when alone (p95 ratio 1.00, against the 2× NFR-PERF-3 allows). The 10,000-item run and the tuning of the caps are Milestone 10's. CSV batches are scheduled for Milestone 9.
- Prices with history (migration 0049, ADR-027): plans, add-on modules, extra users and document packs each have a monthly price (yearly is 10 times it) or, for a pack, a one-off price, before IVA. The super admin drafts a price on the platform's Precios page and publishes it: a rise over what paying companies pay today takes effect 30 days on at the earliest, while a cut, a first price, a pack or something nobody pays yet applies today. Published prices never change, and every charge reads the price in force on the date its period starts. Placeholder prices are seeded for whatever has none (FR-BILL-6).
- Subscription periods (migration 0050, ADR-028): the subscription has an interval (monthly or yearly), a status (`ACTIVE`, `CANCELLED`, `PAST_DUE`) and Ecuador period dates, always computed from the previous period's end with month-end clamping. The document quota now counts the documents made in the subscription's quota window instead of the calendar month: a yearly period holds twelve months of quota up front, an unbilled company's quota renews monthly from its own day, and a period that ended unpaid is never refreshed. Dated removals reach each company at its own next period, and the plan page shows the period and the quota used (FR-BILL-1, FR-BILL-7).
- Payments and bank transfers in core (migration 0051, ADR-029): a company that isn't billed asks for a paid plan and gets a payment with its code (`CB-…`), base, IVA at `IVA_RATE` and total, priced with its add-ons on the day; it reports the transfer with 1 to 5 proof files (PNG, JPEG, GIF or PDF, 2 MB each), which are added, never replaced. The operator verifies or rejects with a reason code; verifying applies the payment at once in one place, recording the subscription as it was: a first payment starts the paid period that day, a renewal from the old end. A refund restores that record, latest first. Payments live in the real company only (FR-BILL-2, FR-BILL-3, FR-BILL-4, FR-BILL-8).
- Plan changes in core (migration 0052, ADR-030): a paying company upgrades, adds extra users or buys an add-on now, prorated by the days left of its period; moves from monthly to yearly now with the unused month credited; and downgrades, goes from yearly to monthly, drops seats or an add-on at the period end, charged and applied by the renewal. A change that rounds to nothing applies at once. Cancelling keeps what was paid for until the period ends and can be undone until then. The user limit counts extra seats; a refunded add-on goes with its money (FR-BILL-5, FR-PLAN-1a).
- Document packs and the write block in core (migration 0053, ADR-031): a company with a quota buys a pack at its price of the day; past the period's quota each document takes one from the oldest pack, and what is left rolls over. Only an untouched pack is refunded. A past-due company can only read and pay; a company the operator suspends, with a reason code, can only read, in its twin too, until reactivated (FR-BILL-5, FR-BILL-7, FR-BILL-9).
- The renewal cycle (`billing.daily`, 06:00 Quito time, migration 0054, ADR-032): the renewal opens 7 days before the period ends; an unpaid company keeps full access for a 7-day grace, is then past due for 14 days, and then moves to Gratis without its extra users and add-ons, as a cancelled company does at its period end. A transfer under review holds the cycle. Each step is emailed to the company's owners and admins and recorded in its activity log. The worker now reads `APP_URL` (FR-BILL-5).
- Card payments through Payphone in core (migration 0055, ADR-033): a company pays any of its open payments by card, applied at once; a lost answer stays pending and the `payphone.reconcile` sweep, every 5 minutes, asks again or expires it, and applies an approved charge that wasn't; a second charge for one payment is flagged for a refund by hand, never applied. Off without `PAYPHONE_TOKEN` and `PAYPHONE_STORE_ID` (FR-BILL-3).
- The company's plan page becomes Plan y pagos: choose a paid plan or change it with its price shown first, extra users, add-on modules, document packs, cancel and resume; each open payment is paid by transfer, with the operator's account (`BANK_TRANSFER_*`) and a proof upload, or by card through Payphone's widget, whose return page confirms as it loads; the payment history. A banner across the app says when the company is past due or suspended (FR-BILL-1, FR-BILL-3, FR-BILL-5, FR-BILL-7, FR-BILL-9).
- The platform's billing screens (migration 0056): Pagos lists transfers to review and opens each with every proof shown, to verify, reject with a reason or refund; Por facturar lists verified payments until the operator records its invoice by access key (an authorized factura for the company's RUC and the payment's total); Cobros con tarjeta lists duplicate and mismatched card charges until settled with a note; a company is suspended with a reason and reactivated from its page (FR-ADM-1, FR-ADM-2, FR-BILL-4, FR-BILL-9).
- Milestone 8 gate passed: the cycle test below, and the owner's Payphone test card run.
- Milestone 8 gate test: one company through Emprende by transfer with its invoice recorded, a prorated upgrade and an extra user by card, a renewal paid in the grace on its old billing day, then an unpaid one through grace, past due and Gratis, on a fake clock. The owner's Payphone test card run is a checklist in `docs/guides/payphone-test-card.md`.
- Personalizado is billed at its negotiated price (migration 0058, ADR-035): the operator starts its first period, or moves a paying company to it, now with the difference prorated if it costs more, at the period end if it costs the same or less, with the modules and limits set meanwhile starting on that date. Renewals charge the negotiated price; a new price re-prices an unpaid renewal and emails the payer. Add-ons can be given as complimentary, never charged (FR-PLAN-1a, FR-BILL-5).
- The notification centre (migration 0059, ADR-036): a bell in the top bar and a Notificaciones page with the member's own notices and a switch per channel for each type their role receives. Each type's channels, defaults, audience and whether it is mandatory are fixed in a catalogue, so a member can only switch what a type allows and a viewer never gets billing notices. The renewal cycle, the price re-pricing notices and the operator's decision on a transfer or a card payment (new: payment confirmed, proof rejected) now go through it, in the app and by email, and a notice from the test copy shows marked as such (FR-NOT-1, FR-NOT-2).
- Email templates in the database (migration 0060, ADR-037): the super admin edits each account and notice email's subject, heading, message, button and footer per language in `/admin/emails`, with a preview, a test sent to their own address, publishing and a history. Versions are never edited or reused; the copy in code is the fallback and the first version. Every email still leaves through the worker's one provider, and lint forbids building a provider elsewhere (FR-NOT-3, FR-ADM-4).
- Document and batch notices (migration 0061, ADR-036): the company is told, in the app and by email, when SRI does not authorize a document, when one never reached SRI on its issue day, when SRI has held one for 24 hours, and when a batch of invoices is done; a re-issue shows in the app, and authorizations arrive as one notice with a count per minute, off until a member turns it on. The events are queued in the transaction that changes the document and told by a job to the real company, also for its test copy (FR-NOT-2, FR-DOC-5, FR-BULK-3).
- Certificate and quota warnings (migration 0062, ADR-036): the owners and admins are told, in the app and by email, when the signing certificate ends within 30, 15 and 7 days and when it has ended (a daily 07:00 Quito job), and the billing managers when a period's documents reach 80 % and 100 % of the quota (every 15 minutes). A key per certificate and step, or per quota window and step, tells each once, and only the closest step is told after a gap (FR-NOT-2, FR-ONB-3, FR-BILL-7).
- Plan-change notices (migration 0063, ADR-036): a price change that owes notice is told to the billing managers of every paying company it reaches, and they can't turn it off; a module losing functions or leaving a plan, and a plan limit going down, are told with their date to the companies that hold them. They are sent in the transaction that publishes or edits (FR-BILL-6, ADR-011). The email job now keeps `number`, `count` and `name`, which its schema had dropped: the document, batch, certificate and quota emails went out with those blank (FR-NOT-2).
- Operator notices (migration 0064, ADR-036): every super admin is told, in a new bell in the platform area, a page of their own (Avisos) and by email, when a company reports a transfer and when a card payment is applied. They have their own tables, written only in system context, and a receipt per super admin, so each marks their own as read. A transfer is queued as `platform.notify` in the company's transaction (FR-NOT-2, FR-ADM-2).
- The dashboard (FR-REP-1): the Panel now shows net sales today and this month (authorized invoices less credit notes), documents by status with what is in progress and what has problems highlighted, the top five products of the month, stocked products with nothing left available, the quota used, and the certificate's expiry. Each part shows only what the person's role and plan reach. It is `dashboard()` in the new `reports` module, composed from reads that `documents` and `inventory` expose.
- Reports (FR-REP-2): a Reportes page with sales (by day, client or product, net of credit notes), documents issued, the IVA summary by rate for the monthly declaration, and the receivables aging, each on screen with a date range and as a CSV that opens in Excel (`;` and decimal commas in Spanish). Reading needs `reports.read`, the file `reports.export` (accountants and above). They are one shape, `runReport()`, so one page and one download serve all.
- The rest of the reports and the accountant's export (FR-REP-2, FR-REP-3): stock movements over a range, with Ecuador's day, and purchases by provider (sent orders, not drafts or cancelled ones), on the same page and CSV; and a ZIP on the Reportes page with every authorization the SRI gave in a month, voided documents in their own folder. The ZIP is written with Node's own deflate, no new dependency.
- CSV import and export of products and clients (FR-MD-1, FR-MD-2): Importar CSV and Exportar CSV on both screens. A file is checked whole before anything is written, so one wrong line changes nothing and the dialog names each line and column to fix; a code (products) or identification (clients) already on file is updated and a new one created. The export is the same file in the person's language, with Spanish Excel's `;` and decimal comma, and imports back as no change. The opening-balance import moved onto the same reader and upload dialog (`kernel/csv-table.ts`, `components/csv-import-dialog.tsx`).
- Bulk invoicing from a CSV (FR-BULK-1, ADR-026): Facturación masiva has an Importar CSV page for a file with one line per product, where lines sharing a reference make one invoice (so an invoice can have many products) and the client is a known identification, blank for consumidor final. The whole file is checked before anything is queued: one wrong row starts nothing and every problem comes back by line and column. It needs Bulk invoicing and the catalogue, not the Sales module, so a Bulk-only plan is no longer locked. Each invoice is made by the worker through the single-invoice pipeline, paid in one payment for its total; the stack view shows the file's reference.
- The jobs view (migration 0065, FR-ADM-5): a Trabajos page in the platform area with each queue's counts, schedule, last run and last failure; the failed jobs, by their error and never their data, each with a Reintentar that puts it back in its queue and is recorded in the platform log; and the documents SRI has held for more than 24 hours across companies, with the test copy's marked.
- The platform activity log and invoice-free payments (migration 0066, FR-ADM-1, FR-BILL-4): a Registro page lists what the super admins changed (plans, modules, prices, the IVA, email texts, retried jobs) newest first, with who did it, filterable by kind and paged; the operator can close a verified payment that needs no invoice (its own company, a test) with a reason, which leaves Por facturar, stays on the payment and appears in the company's activity log. Recording an invoice for a payment already closed now says so before looking the invoice up.
- SRI exchanges for support, and their retention (migration 0067, ADR-038, FR-DOC-13): a Respuestas del SRI page finds a document by its access key, in any company, and lists every call made to SRI with its outcome, messages and, while it exists, the raw answer; each lookup is recorded in the platform log. A nightly job clears the raw copy after 90 days, keeping the summary of each call: the app role may update only that column, only to empty it. The periods are in one `RETENTION` object and `docs/legal/retention.md`.
- Milestone 9 gate (`tests/integration/milestone-9-gate.test.ts`): a month of known documents, credit note, voided and unfinished ones, stock movements, purchases and receivables, with the sales (by day, client and product), tax, documents, movements, purchases and aging reports and the dashboard worked out by hand and held to each other; the accountant's ZIP checked against the database; and an email template edited, previewed, published and written into the next email, then put back as a new version (PRD section 15).
- The QA script for the full review (`docs/guides/qa-script.md`): small flows from one local reset, each leaving data for the next, with the legal texts on; `pnpm run-job <queue>` runs a scheduled job now (local and staging only), and `pnpm test-certificate <ruc> <days>` makes a signature that expires that soon.
- A guide to how the repository is organized (`docs/guides/repo-structure.md`): the folders, the layers and which may import which, what each holds and why, where a new thing goes, and one request followed through every layer.
- The repository stands alone: the old-ADR table, PRD Appendix A's porting map and every citation of an old ADR or path into the previous repositories are gone, their reasoning kept in place. When the PRD is silent, the rule is now to decide and record it in an ADR. What is still to copy from them before they are deleted (deploy patterns, the API docs site) is in `NEXT_STEPS.md`.
- Nueva empresa (FR-USR-5): the organization switcher ends with an entry to set up another company, and **Mi cuenta** keeps its button once you have one, so an account can own several companies, each its own RUC, signature and plan. After setting one up, the shell refreshes to it. The RUC in the switcher's menu now has enough contrast.

### Changed

- The landing page shows the whole product, not only invoicing: the hero speaks of running the business, a new section shows each module (invoicing, sales and collections, purchasing, inventory, bulk invoicing, reports), and the FAQ asks whether one can start with invoicing only and how to switch from another system. The page titles and footer no longer say "para Ecuador" (FR-UX-5).
- The pricing cards show the limits and the modules apart, and a plan lists only the modules it adds to the one before it ("Todo lo de Emprende, más:"). Under the add-ons, a line says what a plan saves against its modules bought one by one; the comparison table groups its rows the same way (FR-UX-5).
- Reportes avanzados is coming soon again, so it is neither sold nor listed: nothing checked its key. Empresa keeps it and gets it when it ships (ADR-011, migration 0080).
- Lint refuses SQL text built from values: `sql.raw` outside the schema's generated CHECKs, and anything but one literal written in place, with no `${…}`, as what `client.query` or `executeSql` runs. The bulk queries that spliced in the final document statuses take them as a parameter. No separate role for system context, with the reasons in ADR-004.
- Sentry reports errors only, on the web and the worker, with URLs kept to their path and no cookies, headers, query or body. Tracing is off: its spans carried each request's headers, cookie and referer (ADR-008).
- The image is half the size, 1.2 GB from 2.4: pnpm's store and metadata cache stay in BuildKit cache mounts, not the image; Next's build cache is dropped; the build is owned as copied instead of stored twice by a `chown`; only web's and worker's dependencies are installed; `infra/` stays out of the build context; and Sentry's Cloudflare integration no longer links wrangler, an optional peer that put Cloudflare's local runtime into the image (`pnpm-workspace.yaml` overrides).
- A two-step code is accepted once: typing one already used, while it's still in its window, says "Ese código ya se usó" and opens nothing, and the code used to turn the second step on can't sign in too (NIST SP 800-63B §5.1.4.2, FR-USR-3, ADR-009).
- Staging is deployed by hand: a merge to `main` runs **Main** (E2E, and staging's Terraform when infra changed) and deploys nothing, and **Deploy to staging** deploys `main`'s newest commit whose Main run passed. A merge that changes only docs starts no run. The production workflow is **Release to production** (ADR-051).
- Web and worker get 30 and 40 seconds to stop (`stop_grace_period`), in the deploy and the local stack. Docker's 10-second default could cut a long request, or kill a job the worker was letting finish.
- One image per commit: the deploy builds `ghcr.io/<repo>:<commit>` only if it doesn't exist, and a release reuses staging's image, tags it `vX.Y.Z` and runs it by digest, so production runs what staging ran (ADR-051).
- A merge to `main` runs only the E2E smoke test before the deploy: its pull request's checks already passed on the same code. A pull request that touches `apps/docs/` builds the docs site (ADR-051).
- The Terraform workflows are **Infrastructure** (`infrastructure.yml`: pull request plans, manual plan, apply and destroy) and **Infrastructure (shared job)** (`infrastructure-job.yml`); Deploy is **Deploy (shared job)**.
- A pull request that changes only docs (`docs/`, `apps/docs/`, `*.md`) skips CI's three checks; any other file runs them all, and `main` always runs everything (ADR-051).
- CI's job summaries name their suite: **Unit tests · config**, **· db**, **· web**, **· core** and **Integration tests**, instead of four untitled "Vitest Test Report" blocks.
- One workflow per event (ADR-051): a merge to `main` runs **Staging** (CI, then Terraform if the infrastructure changed and it is approved, then the deploy), and a published Release runs **Production**, whether staging is up or not; `STAGING_INFRA_ENABLED` switches staging's infrastructure and deploys together. The chained Deploy staging and Release to production workflows are gone, and CI on `main` runs inside Staging. Terraform plans without approval in a `<env>-plan` Environment with read-only tokens; only the apply, of exactly that plan, waits for the `<env>-infra` reviewer.
- The deployed database connections verify the cluster's certificate against its CA (`DATABASE_CA_CERT`, `sslmode=verify-full`), which node-postgres requires of `sslmode=require` too (ADR-048).
- Staging deploys after CI and, when the push changed the infrastructure, after its approved Terraform run, so the app never arrives before the hostname or resize it needs (ADR-048).
- The deploy reads the deploy user, the hostnames and the containers' limits from the environment's `terraform.tfvars`; the `DEPLOY_USERNAME`, `SITE_HOSTS`, `WEB_MEMORY`, `WORKER_MEMORY` and `WORKER_CPUS` GitHub variables are gone. Production's DNS is managed from the start, the previous system's records having gone with it, and production starts on the same 1 vCPU / 2 GB droplet as staging (ADR-048).
- Names without "erp": the database roles are `comprobify_owner` and `comprobify_app`, the local databases `comprobify_local`, `comprobify_test` and `comprobify_e2e`, the deployed ones `comprobify_<env>_db`, and the droplets, paths and Terraform state `comprobify`. The merged migrations that name the role were edited once, before any deployed database ran them; GETTING_STARTED.md has the commands for an existing local container (ADR-050).
- Comprobantes, a product's movements and the notification list page by keyset, with **Anterior** and **Siguiente** instead of page numbers, so the thousandth page costs what the first does (NFR-PERF-4, ADR-047).
- An invoice made from a sale order must use an issue point of the branch of the order's warehouse, as the goods leave from there: core refuses any other (`ISSUE_POINT_WAREHOUSE_MISMATCH`), the invoice-from-order form lists only those issue points, and bulk invoicing lists the orders held in the chosen issue point's warehouse, one batch per warehouse (FR-SAL-4, FR-BULK-1, ADR-042).
- Emails sent for a company (a purchase order, the buyer's copy of an invoice) carry the company's new **contact email** as Reply-To and name it in the footer, which now says the sender address receives no messages. The contact email is asked for in onboarding (prefilled with the account's) and edited in Empresa. A purchase order falls back to the address of the person who sent it. The purchase order's closing line asks the provider to reply to confirm that it received the order and when it can deliver (it read as if the goods had arrived) (FR-PUR-3, FR-DOC-11, ADR-040).
- On a narrow screen the remove button of a purchase or sale order line sits in the corner of its card, instead of alone on a row.
- Lists follow what is typed or chosen, with no button: the search of clients, products, providers, documents, inventory, purchase orders and sale orders applies after a short pause and keeps the cursor, and filters apply when chosen. Clients, products and providers also filter by state (Activos / Inactivos / Todos) and by type or identification, and sort by clicking a column header; the filters and order are in the URL (FR-MD-1, FR-MD-2, FR-MD-3, FR-UX-2).
- A required field left empty (or a value outside its range) is now said under the field, in red and in the app's language, with the cursor taken to the first one, instead of the browser's tooltip in the browser's language. It applies to every field built with the shared form field.
- The operator area is called Administración (Administration), not Plataforma (Platform), in menus, titles and messages.
- Empresa turns off **Agregar establecimiento** and **Agregar punto** at the plan's limit and says why, with a link to the plan, as Usuarios does for invitations; core still refuses past the limit (FR-PLAN-3).
- Accepting the legal texts takes one tick per document still pending, instead of one for all three; each is still recorded as its own acceptance (FR-ONB-8).
- The IVA on subscriptions moves from `IVA_RATE` to a dated table with its history (migration 0057, ADR-034), seeded with 15 % from 1 April 2024 and edited on the platform's Precios page. On the day a new rate starts, the daily job re-prices unpaid open payments and emails the payer the new total; a reported transfer keeps its rate. `IVA_RATE` is no longer read (FR-BILL-2).
- Going live can copy the test copy's active products, clients, providers and invoice templates to the real company, once and in the go-live transaction: what the real company already has is left alone, and templates are moved to the copies. The go-live event records how many (FR-ONB-5, ADR-025).
- An invoice stops offering "Nota de crédito" once nothing is left to credit (FR-SAL-8).
- The nightly stock check: the `inventory.verify` job compares every level with the sums of its ledger and logs any drift (FR-INV-2, NFR-JOB-2, ADR-018).
