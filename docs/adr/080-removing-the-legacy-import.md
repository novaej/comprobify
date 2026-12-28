# ADR-080: Removing the Import from the Previous System

## Status
Accepted

## Date
2026-12-28

## Context

`pnpm import:legacy` (ADR-049) brought the operator's company from restored dumps of the previous system into production on 2026-12-17, and its reconciliation passed. The previous system held no other company, and its repositories are next to be deleted. The import can only read those dumps, so it has nothing left to do. Yet it still has to typecheck, lint and pass its tests with every change to the workflows it calls.

Two pieces came with it that aren't about the previous system. The factura read back from SRI by its access key (`pnpm import:sri-invoice`) serves any company that issued with SRI's free system before moving here. Documents rebuilt from their authorized XML (`documents/imported.ts`, `sri/read-factura.ts`) are what that import uses, and the imported rows are still in the database.

## Decision

**The import from the previous system is removed:** `packages/core/src/legacy/`, `apps/worker/src/import-legacy.ts`, its integration test and guide, `pnpm import:legacy`, the `LEGACY_*` variables and their schema, and the helpers only it used: `importAccount` (accounts written as Better Auth writes them) and `parseCertificatePair` (a PEM key and certificate). No deprecated copy is kept. Git is the archive, and `v1.4.0` is the last release with it.

**What stays:**
- the SRI import, moved to `packages/core/src/sri-import/` with its own guide (`docs/guides/sri-invoice-import.md`);
- `documents/imported.ts` and `readFactura`, which it uses;
- `inOneTransaction`, which `catalog:apply` uses too;
- the `organization.imported` audit action and its wording, since past rows use it;
- sign-in's check of the previous system's bcrypt hashes. An imported account keeps its old hash until its next password change, so removing the check would lock it out. It can go once no account has one: `SELECT count(*) FROM accounts WHERE password LIKE '$2%'` returns 0.

## Consequences

- About 1,100 lines and an integration test fewer to keep working.
- Bringing another company from the previous system would mean restoring the code from `v1.4.0`. Nobody is left to bring.
- ADR-049 stays as the record of how production's data came in.
