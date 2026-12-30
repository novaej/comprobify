# Demo data

`pnpm db:seed` empties your local database and fills it with made-up companies, so every screen has something to show. The reasons behind it are in [ADR-086](../adr/086-demo-data.md).

```bash
pnpm db:seed          # asks you to type 'local'; --yes skips it
```

Stop `pnpm dev` first. It needs `SRI_MOCK_MODE=true` in `.env`.

**Your account.** Super admins are kept across the reset, with their password and their authenticator. If there is none, it asks for an email and makes that account super admin, with the demo password. The platform area then asks for two-step the first time, and later runs keep it.

## What you get

| Company | State |
|---|---|
| Café Andino Demo S.A. | Yours. Live, on Empresa: two branches, a team, 75 days of invoices, a credit note, a guía, one document of each SRI answer, purchase and sale orders in every state, a batch with one failure, payments and overdue balances, stock |
| Ferretería Demo El Tornillo | Yours. Still in Pruebas, on Gratis, with one invoice |
| Consultora Demo Cía. Ltda. | Someone else's. Its first payment waits in **Pagos** for you to review, and its signature expires in 10 days |

It prints the accounts, one for each role. Their password is `comprobify-demo`, or `SEED_PASSWORD` if you set it.

**Not quite like real use:**
- Documents, orders and payments are dated over the past weeks, but stock movements and the activity log carry the moment of the seed.
- The documents without a final answer have no job queued, so they stay as they are until a daily sweep or you act on them.

## On staging

It works there too, with a `SEED_PASSWORD` of its own, but adds to the database instead of resetting it: [Data on staging](staging-data.md#a-the-demo-data). It refuses production. Keep `SRI_MOCK_MODE=true` with it: the companies' RUCs and signatures are made up, so SRI's test service refuses them.

## Changing it

The data is `packages/core/src/testing/demo-data.ts`, written through core's own functions. A new feature worth seeing on a fresh database adds its data there. `tests/integration/demo-data.test.ts` runs it in CI.
