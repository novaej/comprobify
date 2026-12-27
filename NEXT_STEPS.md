# Next Steps

Open work only: nothing finished stays here. Remove a step in the change that finishes it, and a milestone when its gate passes; `CHANGELOG.md` and git keep the history. Requirements and gates are in [docs/PRD.md](docs/PRD.md), section 15.

## Milestone 10

Production is live for the operator's own company since 2026-12-17 (`v1.0.0`), with sign-up closed (ADR-059); staging is off. What is left is opening it to other companies; the gate is in PRD section 15. Everything but the legal pages is the owner's.

- [ ] Owner, or a lawyer: approve the legal texts and answer the open questions in [docs/legal/review-notes.md](docs/legal/review-notes.md); then set `AGREEMENTS_ENABLED=true` and the operator details.
- [ ] Before `AGREEMENTS_ENABLED=true`: a way to anonymize one client or provider on request, which the texts promise (open question 1 in `docs/legal/review-notes.md`): a runbook with the SQL, or an action in the platform area.
- [ ] Owner: set `OPERATOR_NAME`, `OPERATOR_RUC`, `OPERATOR_ADDRESS` and `SUPPORT_EMAIL` in production's `RUNTIME_ENV` and deploy; then read the privacy policy and the terms in **Administración → Documentos legales** and publish them: `/privacy` and `/terms` go public, whatever `AGREEMENTS_ENABLED` says (ADR-076). The DPA can wait for the legal review, but acceptance needs all three published. Mailgun's request below asks for the privacy policy's address, `https://comprobify.com/es/privacy`.
- [ ] Owner: register `comprobify.com` and `docs.comprobify.com` in Google Search Console (a TXT record in Cloudflare), submit both `sitemap.xml`, and ask it to remove results that still show the previous system's pages (ADR-063).
- [ ] Owner: ask Mailgun to lift the account's probation (100 emails an hour per domain). One 1,000-invoice batch emails 1,000 buyers' copies.
- [ ] Owner: the real prices, pack sizes and plan limits in place of the placeholders (platform area: Precios, Planes), the operator's bank account (`BANK_TRANSFER_*`) and Payphone's production credentials (ADR-027, ADR-033).
- [ ] Owner: then `SIGN_UP_OPEN=true` in production's `RUNTIME_ENV`, and deploy (ADR-059).

## After go-live

- **Owner, by 2027-03-14:** the next restore drill, on a fork of production (`docs/guides/backups-and-restore.md`), then every quarter. The copy's settings now include `WEBHOOKS_DISABLED=true`.
- **Owner:** the bulk caps (`BULK_LIMITS`: 50 per company, 150 overall) against SRI's real answer times. The staging run used the mock, so it measured our queues only: about 2 invoices a second for one company, with another company's invoices within 10% of their time alone (ADR-026).
- **Owner, before deleting the previous system's repositories:** keep the final dumps and the previous `ENCRYPTION_KEY` as `docs/legal/retention.md` says, then drop the local `legacy_*_check` databases. The API's documentation is already in this repo (`apps/docs/api/`, ADR-075).
- **Owner, once the previous system's `comprobify` repository is deleted:** rename this repository to `comprobify` (ADR-050); the image name follows `github.repository`.
- **Owner:** make `novaej/comprobify-erp` private. It stays public until the Terraform deploys are settled, because GitHub's free plan limits the permissions private repositories give the plan and apply workflows.

## Milestone 11+ (post-MVP)

- Reportes avanzados, coming soon until then and still in Empresa (ADR-011): decide what it adds over the basic reports, then make it available.
- Retención, liquidación de compra and received XML import. Each new document type also joins the API (`POST /v1/…` in `packages/core/src/api/issuing.ts`, ADR-072) and the Integración plans, in their seed (`API` in `entitlements/catalog.ts`, which a test holds to every available document type) and in production's plan editor.
- Putting the integrations on sale (ADR-067 to ADR-075), once they are tested locally (there is no staging):
     - in the plan editor, `API_KEYS_MAX`, `API_RATE_LIMIT` and `WEBHOOK_ENDPOINTS_MAX` on every plan that can have the module: the Integración plans, and the others too, since any paying plan can buy **Integración API** as an add-on once it is available (`buyAddOn`). Limits come from the plan, so without them an add-on gets no keys or webhooks and the rate limit defaults to 60. New databases seed the Integración plans with 5 keys, 120 requests a minute and 5 webhooks;
     - in production's plan editor, **Guías de remisión** added to the three Integración plans, which the seed now gives new databases (ADR-072);
     - the add-on's price, and the Integración plans out of draft;
     - a plan change from Integración to a plan without the API offers to keep it as the add-on, in the same payment, so the company's systems don't stop (decided 2026-12-27). Today the API stops at the change, and the add-on can't be bought in advance (ADR-072); a change to a plan that includes the API needs nothing;
     - **Conexión con IA** (`MCP_READ`, and `MCP_WRITE` to operate) included in the top plan and sold as an add-on to the others, Integración included (decided 2026-12-27; the plans themselves in the owner's pricing notes); the MCP server's rate limit is the plan's `API_RATE_LIMIT`;
     - last, **Integración API** and **Conexión con IA** from coming soon to available. The landing's cards for them and the pricing page follow on their own, within 30 seconds.
- **Owner, to put the API on its own host** (until then `/v1` answers on the app host, behind `API_ACCESS`, ADR-071):
  - add `api.comprobify.com` to production's `hostnames` in `infra/terraform/environments/production/terraform.tfvars` and apply; this makes the proxied DNS record (production manages its DNS) and, at the next deploy, gives Caddy the name;
  - only once that name answers, set `API_URL=https://api.comprobify.com` in production's `RUNTIME_ENV`, and deploy: set first, `/v1` stops answering on the app host before the new one exists;
  - in Cloudflare, a rate limit per address on requests to it, so bad keys never reach the database's counter (ADR-067);
  - in Better Stack, a second monitor on `https://api.comprobify.com/health`, for the new name's DNS and Caddy; the app host's monitor stays as it is, since every host keeps answering `/health`.
  - the MCP server moves with it, to `https://api.comprobify.com/mcp`: assistants connected before must connect again, since their tokens are bound to the old address (ADR-074);
  - in the same change as `API_URL`, the docs' addresses: `https://app.comprobify.com/v1` and `/mcp` in `apps/docs/api/` and `apps/docs/guia/asistentes.md`, and the OpenAPI copy's server in `openApiDocsCopy` (`packages/core/src/api/openapi.ts`), then `pnpm docs:openapi` (ADR-075);
  - Check: `curl -i https://api.comprobify.com/v1/me` answers 401 with `application/problem+json`, `https://app.comprobify.com/v1/me` answers 404, `https://api.comprobify.com/es/login` answers 404, and `https://api.comprobify.com/.well-known/oauth-protected-resource/mcp` names `https://app.comprobify.com/api/auth` as its authorization server.

## Waiting on something

- **When picomatch ships a fix:** remove the `auditConfig.ignoreGhsas` entry for GHSA-fc5q-39xc-vjpf from `pnpm-workspace.yaml` (ReDoS through extglobs; only build and file-watching tooling reaches it), and run `pnpm audit --prod --audit-level high`. Checked 2026-12-27: no patched release yet (4.0.7 is affected).
- **When English-speaking companies sign up:** the user guide in English, page for page under `apps/docs/en/guide/`, which today points to the Spanish one (ADR-057). Links from each screen to its own page of the guide can come one screen at a time.
- **When VitePress 2 is stable:** move the docs site to it, and drop the `vitepress>vite` override in `pnpm-workspace.yaml` with the root's `vite` dev dependency that keeps the tests on vite 8. 1.6.4 asks for vite 5, which has no fix for GHSA-p4f5-76q4-ffq7, so it runs on 6.4.6.
- **When transport operators sign up:** the vehicle plate on their invoices, excluding taxis (Anexo 25, Ficha v2.33).
- **When a list grows:** keyset paging for the smaller lists still on OFFSET (sale and purchase orders, bulk batches, the catalog, the platform's log and notices), each in its turn (ADR-047).

## Not scheduled

Ideas and leftovers with no date. Each needs a decision before it's built.

- **The web's own lines carrying the request's id** (ADR-062). The jobs a request queues carry it as their trace, but a line the web writes during the request doesn't: Next.js has no clean place to open a log context per request. The public API's routes already do, through `apiGet` and `apiPost`, whose request id is the trace (`apps/web/src/server/api.ts`); pages and server actions don't.
- **Audit (ADR-041):** an operator's read of a company's operations log (the platform log records the lookup of SRI exchanges only).
- **Minimum stock per product,** so the dashboard's "low stock" (FR-REP-1) and the post-MVP stock-below-minimum notice (FR-NOT-2) mean below a threshold; today the dashboard lists stocked products with nothing available.
- **Reports:** retenciones issued and received in the tax summary (FR-REP-2) arrive with the document type; XLSX is not planned, since the CSV opens in Excel. The accountant's ZIP is built in memory, up to 65,535 files (no ZIP64): revisit if a month ever comes near it.
- **Bulk invoicing:** a CSV batch could also import the file as sale orders to invoice from the batch screen, on plans with Sales (`SALE_ORDERS`); today a CSV makes invoices directly. A CSV batch pays every invoice with one method; per-invoice payment columns are not offered.
- **Automating transfer review:** match a company's bank transfer to its open payment from the bank's statement or an API, so the operator reviews only what doesn't match (today every proof is reviewed by hand, ADR-029). Card payments through Payphone already confirm themselves. Before sign-up brings many companies, with the next item: these are the operator's two bottlenecks. Billing keeps each company's own renewal day; fixed billing days (the 1st or the 15th) were considered on 2026-12-27 and declined.
- **Automating the invoice for a subscription payment:** once a payment is verified, issue Comprobify's factura to the company from the operator's own company in the app, on its own. Today the operator issues it by hand and records its access key under the platform's **Por facturar** (`platform/billing.ts`).
- **Which company a sign-in opens** (with the branch selector below). Today a new session has no active company, so it opens the first by name (`chooseActiveOrganization`). Open the one the user last worked in instead (a `last_tenant_id` on the user, written by the switcher, and the same test-or-production side), and ask with a chooser only when there is none or it's no longer theirs (removed, or the company suspended). Someone with one company never sees the chooser. The chooser can carry the branch choice once the selector exists.
- **A branch selector** under the company switcher, stored on the session, with "Todas las sucursales" as an explicit choice. It sets defaults (the invoice form's issue point, the order forms' and stock screens' warehouse) and narrows the day-to-day lists and the dashboard; a banner says when one branch is chosen. It never narrows the tax summary or the accountant's export (the SRI declaration is per RUC); other reports stay company-wide unless a branch is picked in the report. A member whose issue points sit in one branch has it fixed; the twin keeps the choice by branch code. Needs its own ADR (documents and purchase orders derive their branch from the issue point and the warehouse; clients, products and providers are company-wide).
- **Guías de remisión:** one that leaves before its invoice (dispatch first), with the lines and quantities of the order, a shipped-so-far balance, and a way to tie the later invoice to it (ADR-023). Today only the first recipient is searchable by client, and the others take their invoice through the invoice search (ADR-017); the guía is not offered by plate catalogue or carrier directory.

## Open questions

See [docs/PRD.md](docs/PRD.md), section 17.
