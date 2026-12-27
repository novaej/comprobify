# ADR-077: The Launch Catalog

## Status
Accepted

## Date
2026-12-27

## Context

Plans, the modules in each, their limits and every price live in the database, edited in the platform area (ADR-011, ADR-027). The seed in code gave a new database placeholders, and about thirty integration tests are written against them. Setting the real catalog by hand meant some sixty edits in the platform area, done once locally and again in production, with nothing to compare the two, and repeated at every later change.

The owner's pricing decisions of 2026-12-27: every SRI document type in every plan, now and as new ones ship; plans that differ by what the business does (Emprende invoices, Negocio runs a store, Empresa has several branches or connects systems); the API and the AI connection as add-ons below Empresa; prices well under the market's management tier, with invoicing alone left to compete on experience, not price.

## Decision

**The catalog Comprobify sells is a file, `packages/core/src/platform/launch-catalog.ts`:** each plan's modules and limits, and the price of every plan, add-on, extra user and pack. **`pnpm catalog:apply --super-admin <email>`** compares a database with it and makes only the differences, through the platform area's own functions (`applyLaunchCatalog`): each change is in the admin log, and a removal, a lower limit or a price rise that reaches paying companies is dated ahead and told to them, as in the editors. The whole run is one transaction, a dry run unless `--commit`; a second run finds nothing to do. Editing the file and running it again is how the catalog changes; the platform area still edits anything by hand.

**What it leaves alone:** plan and module statuses (draft, coming soon, available), which are launch decisions made in the platform area; names; Personalizado, set per company; plans the database lacks, which it names and skips.

**The seed stays the placeholders** that a new database and the tests start from (ADR-027). A new database for real use runs the script after its first migrate step.

**Coming-soon document types are in every plan already** (retenciones, liquidaciones), so nothing changes in any plan the day one becomes available.

## Consequences

- Local and production reach the same catalog from one command, reviewed as a dry run first.
- It is for setting the catalog up before launch. Once companies pay, prices change in the platform area, with its notice rules, and the script isn't needed. A change made there is undone by a later run unless the file is changed to match; the dry run shows it before anything is kept.
- The catalog in production is visible in the repo, which is public until it's made private.

## Alternatives considered

- **Change the seed.** Only reaches new databases, and rewrites the tests built on the placeholders.
- **Hand edits in the platform area.** Sixty edits twice, with nothing to check one database against the other.
- **A migration.** Bypasses the editors' notice rules and the admin log, and can't be dry-run.
