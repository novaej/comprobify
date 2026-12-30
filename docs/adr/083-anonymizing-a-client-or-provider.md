# ADR-083: Anonymizing a Client or Provider

## Status
Accepted

## Date
2026-12-29

## Context

The privacy policy and the DPA promise that when a company asks support to erase a person from its catalogs, Comprobify anonymizes that entry: "la entrada queda sin nombre, identificación ni datos de contacto, y lo que la usa conserva su historia". That covers only an entry that isn't on an authorized document, which the tax period keeps. Nothing did it, so it blocked `AGREEMENTS_ENABLED=true` (open question 1 in `docs/legal/review-notes.md`).

A client's or provider's personal data sits in more than its row:
- the same person's entry in the test copy, which go-live and resets copy master data into (ADR-025, ADR-043);
- the activity log, whose create, edit and status entries carry an "identification · name" label for 7 years (ADR-041, ADR-064), and which the app can't change;
- documents, whose buyer is a snapshot (SRI rule 15).

The app has no screen where the operator edits a company's data, and rule 12 allows no deletes.

## Decision

**One action in the platform area,** on the company's page: **Anonimizar un cliente o proveedor**. The operator picks client or provider and types the identification. The page lists the entries with it, in the company and its test copy, and the operator confirms. `anonymizeParty` (`platform/anonymize.ts`) runs it in system context, as one transaction, over both copies:
- **The entry:** the name becomes `Anonimizado`; the identification becomes `ANON-` and the entry's id, which keeps it unique; emails, phone and address are emptied. It's deactivated and `anonymized_at` is set. From then on, editing or reactivating it fails with `ANONYMIZED`.
- **The activity log:** `app_anonymize_audit_labels`, owned by the owner role and callable only in system context (like the prunes, rule 12), rewrites the labels of the entry's own create, edit and status events in that company to the anonymized identification and name. The events stay: what was done and when is still recorded; whom it was done to isn't. The company's log records `client.anonymized` or `provider.anonymized` with no name, and the operator as the actor.

**Refused while a document names it.** For a client, the real company's documents with that client or that buyer identification count, in any status but `NOT_AUTHORIZED`: authorized and voided documents are kept for the tax period, and those on their way to SRI may still be authorized. A document SRI refused for good isn't a comprobante; it keeps its snapshot as the history the texts say is kept. Test-copy documents aren't comprobantes either and don't count; a reset empties them. Providers are on no tax document yet. Liquidaciones de compra and retenciones will need the same check when they arrive.

## Consequences

- The texts' promise exists, and it leaves a trace in both logs.
- An activity log entry can change, through one system-only function, and only its label. The log stays append-only for the app.
- Labels from before an identification was corrected still name the old one; the function matches the current identification. A correction is rare, and the operator can check the log on the company's page.
- Copies of the person's data outside the catalog stay until their own retention ends: emails in the email log (ADR-065), a CSV batch's failed lines, a purchase order's `emailed_to`. The texts promise the entry, and these are history of what was done.
- Additional recipients of a guía de remisión are only in its XML, so the documents check can't find them. The operator asks the company whether the person received goods by guía.
