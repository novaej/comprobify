# ADR-085: A Copy of Production on the Operator's Computer

## Status
Accepted

## Date
2026-12-30

## Context

Some problems show only with the exact data that caused them. Copying production by hand goes wrong easily: restoring as the app role, or without grants, leaves a database the boot guard refuses, and a worker running during the restore takes production's queued jobs, emails and SRI calls among them (CLAUDE.md mistake 13). Staging, where the restore runbook puts a copy, is off. Everyday work doesn't need any of this: it has the demo data (ADR-086).

## Decision

**One command, `pnpm db:copy-production`, for a problem nothing else reproduces:**
- **It refuses unsafe settings:** `APP_ENV` other than `local`, SRI not on the mock, webhooks on, or an email provider other than `log` or `none`. Payphone's token is only warned about, since nothing in it says whether it is a sandbox one.
- **It works in a database of its own and swaps it in at the end.** The jobs, sessions and tokens are deleted there, so a running app never sees them, and a failure leaves the local data as it was.
- **It streams the dump,** so production's data is never a file on disk.
- **It drops DigitalOcean's own column setting** (`pg_attver`) on the way. Their build of Postgres marks every column with it, and any other Postgres refuses it. Only those lines go, and never inside a table's data. A setting it doesn't know stops the copy.
- **It restores as the owner role and keeps the grants,** which the app's rights and boot check need.
- **It never asks for production's keys.** No company's signature can be opened from the copy, and two-step is turned off in it. Re-encrypting them under the local keys was considered, since both rotations exist (ADR-052, ADR-082), and left out: it would put every company's signature within reach of one laptop.

## Consequences

- Issuing in the copy needs a test signature.
- The copy still holds companies' clients and invoices. The guide keeps it as the last step, and has it deleted afterwards; whether the legal texts should mention it is a question for the lawyer (`docs/legal/review-notes.md`).
- The settings are checked when the command runs, not afterwards: turning email or webhooks back on with the copy in place is on the operator.
- The quarterly restore drill stays as it is: this proves nothing about the backups.
