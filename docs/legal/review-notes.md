# Legal Texts: Review Notes

The Terms of Service, Privacy Policy and DPA in `packages/core/src/agreements/texts/` are **v2 drafts awaiting the owner's or a lawyer's approval**. Until then `AGREEMENTS_ENABLED` stays `false`, so no company is asked to accept them and go-live doesn't require them.

Editing a text and deploying publishes a new version, and companies that accepted an older one are asked to accept again.

## v2 (2026-12-20): the texts describe the system as it is

v1 was ported from the previous product, an invoicing API, with only untrue statements removed. v2 rewrites what changed since: billing, the test copy, bulk invoicing, receivables, notifications, the operator's area and the actual logs. It also describes the planned integrations (public API, webhooks, AI assistants through MCP), so they can ship without a new version if they match what is written.

**All three**
- The service is an ERP: documents, catalogs, inventory, purchases, sales, receivables, reports and notifications. Guías de remisión bring their recipients and carriers as data subjects; suppliers include natural persons, for the coming liquidaciones de compra and retenciones.
- The integrations are described as "when available": API keys (test for the test copy, live for production, stored hashed, revocable), webhooks to the client's endpoints (signed), and AI assistants a user authorizes, which change nothing without the user's confirmation. What they do counts as the client's own instruction; the API's apps and the assistants' providers are recipients the client chooses, never Comprobify's sub-processors.
- Sub-processors carry where they process data: DigitalOcean (`nyc1`), Cloudflare (which also hosts the docs site), Mailgun, Sentry, Better Stack (logs and uptime).
- Catalog entries are deactivated, never deleted (CLAUDE.md rule 12). The texts no longer promise deletion: the client deactivates from the app, and asks support to suppress a person's data, which the operator does by anonymizing the row (v1's open question 1).

**Privacy Policy**
- Section 1: Comprobify is controller for user accounts and sessions, the commercial relationship (subscription, payments, Comprobify's own invoices to the client) and the acceptance evidence; processor for everything else.
- Section 2: the data table, rebuilt from the schema: sessions with IP and user agent, remembered devices, roles and issue-point limits, the certificate, document data by type, operation data with bulk loads, emails sent on the client's instruction, payment data with what is dropped from Payphone's answer, Comprobify's invoice data, the activity log, notifications, acceptance evidence, and the integrations' data.
- Section 3: legal bases one by one (contract, legal obligation, legitimate interest, the controller's instruction, consent for nothing today).
- Section 5: the measures that exist: the least-privilege roles and the system role, key rotation, encryption at rest, the remembered device and its revocation, the company's idle timeout, the operator's always-asked second step, the allow-listed logs, daily backups with 7 days of point-in-time recovery.
- Section 6: rewritten from the code. The technical logs carry no IP address (the logger's allow-list has no such field, and Caddy writes no access log); they hold event names and internal ids, kept 30 days at most. IP addresses are stored only in sessions, in acceptance evidence, and hashed in the rate-limit counters.
- Section 7: the cookies that exist: session, remembered device, language; the theme in local storage; Payphone's widget's own.
- Section 8: a retention table from `docs/legal/retention.md`, the test copy's reset, backups, and the anonymization on request.
- Sections 9 to 11 are new or expanded: the LOPDP rights in full, self-service exports, the Superintendencia; no automated decisions; breach notification.

**Terms of Service**
- Section 1: the owner accepts for the company, before going live.
- Section 2: issue date and the next-day re-issue (FR-DOC-6), correction under the same number, void recorded after SRI.
- Section 3: users and ownership transfer, the test copy and going live, the certificate's authorization (including bulk and re-issue), emails to third parties.
- Section 4: billing as built (ADR-027 to ADR-035): yearly at ten months, add-on modules, extra users, packs that don't expire, IVA on top, prorated upgrades and deferred downgrades, renewal 7 days ahead, 7 days of grace, restricted access, Gratis 14 days later, a transfer in review pausing the cycle, 30 days' notice for a rise or a module taken from a plan, Personalizado and complimentary, pack refunds only unused, suspension not lifted by paying.
- Section 6 is new: the integrations.

**DPA**
- Section 3: the data subjects and categories above.
- Section 4 is new: how the client instructs, including the API and assistants.
- Section 5: a 72-hour breach notice, and a duty to warn of an unlawful instruction.
- Section 7: 30 days' notice of a new sub-processor, with a right to object and to leave without penalty.
- Section 8: retention, anonymization, the test copy, returning the data through the exports, backups.

## Since v2 (2026-12-23), before any company accepted

Still drafts, so these join v2 rather than a v3:

- Privacy Policy section 8: in-app notifications are kept 180 days, and the activity log 2 years for the account (sign-ins, members, settings, certificate, plan, payments) and 7 for operations (ADR-064). Section 7 (the activity log) says the same.
- Privacy Policy section 2 and DPA section 3: a guía's carrier includes the vehicle's plate, which can identify a person.
- The email log (ADR-065): Privacy Policy section 2 lists the emails sent for the company with their content, masked single-use links and who reads them; section 8 and DPA section 8 give its periods, 90 days for the content and 2 years for the rest, with Mailgun's own records apart.
- The integrations as built (ADR-067 to ADR-074), compared on 2026-12-26:
  - Privacy Policy section 5 said an assistant makes only changes the user confirms *in the Service*. As built, the user approves in the conversation with the assistant, and the assistant then sends a second request (`confirm_action`); Comprobify sees that request, not the person's approval (ADR-074, no MCP elicitation yet). The text now says so.
  - Privacy Policy section 8 now gives the integrations' periods: each key's daily request counts 2 years, a stored answer to an Idempotency-Key 24 hours, the webhook delivery log 30 days, an assistant's grant until it is revoked, and an assistant's previews 30 days (`docs/legal/retention.md`).
  - Unchanged and matching what was built: keys stored as a hash and revocable, test and production keys, webhooks signed and sent only to the addresses the client sets, what a key or an assistant does counted as the client's with the permissions of the person who gave it, the assistant's provider chosen by the client and not a sub-processor (Terms section 6, Privacy Policy section 4, DPA section 4). What reaches the assistant's provider is the tools' results, which can hold buyers' and clients' personal data; Privacy Policy section 4 covers it as a recipient the client chooses.
  - "Cuando estén disponibles" taken out of the three texts on 2026-12-27, before the integrations go on sale: each passage now depends on the client's plan ("si su plan las incluye") or on the client using them, which holds while no plan includes them. The texts are still drafts, so no company accepts a new version yet.

## What the texts rely on

A change to any of these is a change to the texts, in the same piece of work (`docs/guides/documentation-checklist.md`):

| The texts say | Where it holds |
|---|---|
| Logs carry no IP, headers, bodies or credentials | The allow-list in `packages/config/src/logger.ts`; no `log` directive in `infra/deploy/caddy/` |
| Sentry gets no headers, bodies or IP | `apps/web/src/lib/sentry.ts` (`sendDefaultPii: false`, `scrubEvent`), the worker's `Sentry.init` |
| Sessions last 7 days and are pruned a day after | `SESSION_LIFETIME_SECONDS`, `pruneIdentityTables` |
| Rate-limit counters are hashed and pruned after a day | `packages/core/src/identity/rate-limit.ts` |
| A device is remembered 30 days, never the operator's | ADR-045 |
| Payphone's payer details are dropped | `packages/core/src/billing/payphone.ts` |
| A text reaches companies and the public only when the super admin publishes it; the privacy policy and the terms are public, with the operator's details and no company's (ADR-076) | `platform/agreements.ts`, migration 0091's triggers; `/privacy` and `/terms`; `packages/core/src/agreements/index.test.ts` refuses a company placeholder in either |
| Files (proofs, logos) are in the database | `payment_proofs`, `tenant_logos` |
| The retention periods | `RETENTION` in `packages/core/src/kernel/retention.ts`, tabled in `docs/legal/retention.md` |
| Notifications and the activity log are deleted after their periods, and only then | `app_prune_notifications`, `app_prune_audit_events` (migration 0081, ADR-064), which refuse a more recent cutoff |
| The email log keeps content 90 days and rows 2 years, single-use links masked, platform emails not stored | `withEmailLog` and `maskTokens` (`packages/core/src/email/log.ts`), `pruneEmailLog`, `app_prune_email_log` and the `email_log_protect` trigger (migration 0082, ADR-065) |
| The billing rules | `BILLING_DAYS`, `NOTICE_DAYS`, `YEARLY_MONTHS`; ADR-027 to ADR-035 |
| API keys are stored as a hash and can be revoked | `createApiKey`, `revokeApiKey` (`packages/core/src/tenancy/api-keys.ts`, ADR-068) |
| Webhooks are signed and go only to the client's addresses | `packages/core/src/webhooks/signing.ts`, `address.ts` (ADR-069) |
| An assistant's change takes a preview and a second request | `packages/core/src/assistants/actions.ts`: only `confirm_action` runs a stored preview, once, within 10 minutes (ADR-074) |
| No analytics or ad cookies | Nothing in `apps/web` loads one |
| Servers in the United States | `region = "nyc1"` in `infra/terraform/environments/production/` |
| Mailgun and Better Stack in the United States | Mailgun's US region (`MAILGUN_REGION` `us`, the default); the Better Stack source on a US cluster (us-west-2), checked 2026-12-21 |
| Sentry keeps no IP addresses, 90 days at most | *Prevent Storing of IP Addresses* on in the organization's Security & Privacy, checked 2026-12-21; Sentry's retention is set by the plan (30 days on the free plan, 90 on the paid ones), not by a setting |
| Technical logs kept 30 days at most | Better Stack's free plan keeps logs 3 days and the metrics built from them (counts by event and outcome, nothing personal) 30 days, checked 2026-12-21; a paid plan with longer retention breaks the promise |

## Open questions for the owner or a lawyer

1. **Anonymizing a catalog entry.** Built (ADR-083): **Administración → Empresas →** the company **→ Anonimizar un cliente o proveedor**. It empties the entry in the company and its test copy, and the activity log's labels for it, and is refused while a document other than one SRI refused names it. The lawyer confirms that a refused document keeping its buyer, and the email log keeping its copies until their retention ends, fit "lo que la usa conserva su historia".
2. **The tax period.** The texts keep documents for 7 years, the longer of Código Tributario art. 55's periods. `docs/legal/retention.md` also cites the Reglamento de Comprobantes de Venta, art. 41; the accountant confirms.
3. **LOPDP obligations of the operator** a lawyer should confirm: whether a data protection officer (delegado) is required, any registration with the Superintendencia, the response period for rights requests, the breach-notice period to it, and what an international transfer to the United States needs (every sub-processor but Cloudflare's edge is there, and the texts only inform of it). The Superintendencia is working and issues its own rules, among them a general rule on transfers (Registro Oficial, 13 February 2026) and the delegado's registration: the lawyer checks the texts against them. The texts defer to "the LOPDP's periods" for all of these.
4. **The commitments that are new in v2:** the 72-hour breach notice to the client, 30 days' notice of a new sub-processor with a right to leave, and a complimentary plan withdrawn only with notice. Each is the operator's to keep by hand.
5. **The integrations.** Compared with what was built on 2026-12-26 (above). Two readings for a lawyer to confirm: an API key keeps working after the person who made it leaves (ADR-068), so the texts' "con los permisos del usuario que la otorgó" is read as the permissions when it was made, unless the texts say so outright; and an assistant's change rests on an approval Comprobify can't see (Terms section 6 puts reviewing what is confirmed on the client).
6. **Suppliers as data subjects.** Suppliers are often companies, and only natural persons are protected by the LOPDP; the DPA names natural-person suppliers explicitly.
7. **ERP data in general** (inventory, purchases, orders, receivables) is described by category. A lawyer should check that this is enough.
8. **Operator details.** The texts name the operator as a natural person with a RUC, from `OPERATOR_NAME`, `OPERATOR_RUC`, `OPERATOR_ADDRESS` and `SUPPORT_EMAIL`, set when agreements are enabled.
9. **Placeholders.** Each company's accepted copy fills `{{cliente.razonSocial}}`, `{{cliente.ruc}}`, `{{operador.*}}` and `{{soporte.email}}`, and that copy is stored exactly as shown.
10. **A copy to solve a problem.** As a last resort the operator may copy the database to an encrypted computer to find a problem only its data shows, and delete it afterwards (ADR-085). No signature can be opened from it, but the companies' clients and invoices can be read. Should the privacy policy and the DPA say so, beside the access for support they already describe?
