# ADR-086: Demo Data for Working Locally

## Status
Accepted

## Date
2026-12-30

## Context

A new local database is empty, and filling it by hand takes an hour: a company, a signature, clients, products, orders, documents in each state. A copy of production (ADR-085) isn't the answer for everyday work: once other companies are there, it is their clients' data. The load test's seed (ADR-053) makes volume, not variety.

## Decision

**`pnpm db:seed` resets the local database and fills it with three made-up companies:** one live with everything, one still practising, and one of someone else's with work for the operator.

**It writes through core's functions,** with the clock set in the past and a mock SRI of its own giving each answer. The data then obeys today's rules, and a rule that changes breaks the seed's integration test instead of leaving stale rows. Raw inserts, or a stored dump, would be faster to run and quietly wrong after the next migration.

**Nothing leaves it.** What core asks to queue is kept in memory: the notices are delivered to the bell, and no email or SRI job reaches the worker.

**Super admins are carried over the reset,** rows and all, so the password and the authenticator stay the same. An account rebuilt from `.env` would need its password there and two-step set up again each time.

**The operator's own company can come too,** from `SEED_COMPANY_*` in their `.env`. The repo is public, so its name, RUC and signature are never in the code. It is the one company here that SRI's test service accepts, so it starts with no documents: whatever SRI receives is what the operator issued.

**Never in production,** and outside local only with a password that isn't the public default.

## Consequences

- A fresh, varied database takes under a minute, the same each time.
- A feature worth seeing locally adds its data to the seed.
- Dates the database sets itself, such as stock movements' and the activity log's, are the seed's own moment.
