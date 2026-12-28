# Importing a factura issued elsewhere

A factura a company issued outside Comprobify, such as with SRI's free system before it moved here, can be kept in Comprobify as history. SRI holds it, so the script reads it back from SRI by its access key: no file is needed. The decisions are in [ADR-049](../adr/049-importing-from-the-previous-system.md). The operator runs it: it writes to a real company.

SRI's list of issued documents (`<ruc>_EmitidosAutorizados.txt`, from SRI en línea) has each key in its `CLAVE_ACCESO` column.

## Running it

In production, on the droplet, inside the worker's container, whose environment already has the database and SRI settings:

```bash
cd /opt/comprobify
docker compose exec worker sh -c 'cd /app/apps/worker && node --import tsx src/import-sri-invoice.ts --ruc <ruc> --access-key <the 49 digits> --as <email>'
```

Locally, `pnpm import:sri-invoice --ruc <ruc> --access-key <the 49 digits> --as <email>` reads `.env`.

It asks SRI's authorization service for the factura, then checks it:
- the key is valid and belongs to the company's RUC;
- SRI holds it as authorized;
- it isn't here already;
- the company has its branch and issue point.

The script prints the factura's number, date, buyer and total, whether its buyer was added as a client, and the issue point's next number. A dry run rolls back: add `--commit` to keep it. `--leave-unpaid` leaves it open in receivables instead of recorded as collected on its issue date. `--as` is a member who can issue and manage the company, usually its owner.

## What it does on `--commit`

- keeps the factura as authorized history, read-only, with SRI's answer under its SRI calls;
- links it to its buyer as a client, adding one if none has that identification (never consumidor final);
- moves the issue point's next factura number past it, so Comprobify never gives that number again. It never moves it back.

Check it in the app: **Comprobantes** lists it with its RIDE and XML, and **Nueva factura** offers the next number.

If SRI doesn't answer (`SRI authorization unreachable`), nothing was kept: SRI's service drops now and then, so run it again in a few minutes.
