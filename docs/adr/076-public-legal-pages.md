# ADR-076: Publishing the Legal Texts, and Their Public Pages

## Status
Accepted

## Date
2026-12-27

## Context

The legal texts live in the repo (`packages/core/src/agreements/texts/`), and the migrate step turned every change into a new version (FR-ONB-8). While the texts are drafts under legal review, that numbered versions nobody could accept: the local database reached version 2 and production one per deploy that changed a text, so the first version companies would accept could be 3 or 4. A version should exist only once the owner decides the text is final.

The privacy policy and the terms were also read only inside the app, behind `AGREEMENTS_ENABLED`. Anyone should be able to read them without an account: Mailgun asks for the privacy policy's public address before lifting the account's probation, a sign-up page normally links both, and the LOPDP expects a privacy policy wherever personal data is processed, which production already does.

## Decision

**The repo's text is a draft; the super admin publishes it.** The migrate step keeps one draft row per text in step with the repo (`syncAgreementDrafts`), written in place, carrying the number it will have. **Administración → Documentos legales** (`admin/legal/`, `platform/agreements.ts`) lists each text's published version and its draft, shows the draft as written, placeholders included, and **Publicar la versión N** makes it the version (`publishAgreementTemplate`), recorded in the platform log as `agreement.published`. A draft the same as the published text is not offered. The statuses are `DRAFT` and `PUBLISHED`, with the trigger generated from `AGREEMENT_TEMPLATE_TRANSITIONS` (rule 17); a published version never changes again, and only a published version can be accepted, both enforced by triggers. Writes need system context (`app_protect_platform_table`); the app may update a template, never insert one.

**Companies and the public site read published versions only.** Until all three texts are published, the company's **Documentos legales** says they are under review, nothing can be accepted, and with `AGREEMENTS_ENABLED` go-live stays closed. Once a company has accepted a version, publishing the next asks it again, as before.

**The versions so far fold into one draft.** Migration 0091 keeps every version up to the last one a company accepted as published, deletes the later ones no company accepted, and makes the latest text the draft numbered after the last accepted one: version 1 where nothing was accepted, as in production. It is the one delete this table has, in a migration, of rows nothing points at; the app still deletes nothing (rule 12).

**`/privacy` and `/terms`, in the marketing area and on the landing host (ADR-048), show the current published version** of each text, filled with the operator's details alone (`publicAgreement`, `personalize` with no client), with the version and its publication date. The texts are in Spanish only, which governs; the English page says so above the same text. A unit test holds the two texts to operator placeholders only.

**They answer once a version is published and the operator's details are all set, independent of `AGREEMENTS_ENABLED`** (`publicLegalParties` in the web runtime). Reading a text and being made to accept it are different: the flag still decides acceptance at go-live. Until then each page answers 404, and its footer link and sitemap entry are left out. The paths are `/privacy` and `/terms`, like `/pricing` and `/support`, apart from the app's `/legal/…`, where a company reads its own copy. A published text is read once every five minutes per process at most (`server/public-legal.ts`), and publishing clears it in the process that served the publish; one not published yet is asked for on each view.

**The data processing agreement stays in the app.** It is a contract with each company and names it; there is nothing to fill in for a visitor.

## Consequences

- Editing a text in the repo changes nothing anyone sees until the owner publishes it, after reading it on the platform page; the deploy that carries the edit only refreshes the draft.
- Production's texts become one draft each at version 1 with the migration: the public pages and acceptance wait for the owner to publish them.
- A newly published version shows on the public page at once in the web process that published it, and within five minutes in any other; companies that accepted an earlier one keep their own copy in the app.
- Tests publish the drafts the migrate step leaves, as the super admin would: the integration setup and `tests/e2e/legal.ts`, since the platform area needs two-step verification the E2E suite turns on later.

## Alternatives considered

- **Revise an unaccepted version in place, keeping the migrate step as the publisher.** Stops the count growing but still publishes every draft to the public site and to companies the moment it is deployed.
- **A command to publish** (`pnpm agreements:publish`). Needs database access to production and leaves nothing in the platform log.
- **The public pages behind `AGREEMENTS_ENABLED`.** Ties publication to acceptance, while Mailgun and the LOPDP need the policy readable first.
- **The DPA public too.** Its first paragraph names the company accepting it; a generic copy would read as a contract with nobody.
