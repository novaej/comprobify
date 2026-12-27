# Límites e idempotencia

## Solicitudes por minuto

Cada API key tiene un límite de solicitudes por minuto, según el plan. Cada respuesta dice cuánto queda:

| Encabezado | Qué dice |
|---|---|
| `RateLimit-Limit` | Solicitudes permitidas por minuto. |
| `RateLimit-Remaining` | Cuántas quedan en este minuto. |
| `RateLimit-Reset` | Segundos hasta que el contador vuelve a cero. |

Al pasarlo, la respuesta es `429` [`RATE_LIMITED`](/api/errors/RATE_LIMITED) con `Retry-After`: espera esos segundos antes de repetir. Para muchas facturas a la vez, la **Facturación masiva** de la aplicación las emite por ti.

## Otros límites

- El cuerpo de una solicitud, hasta 1 MB.
- Una factura, hasta 500 líneas y 10 formas de pago.
- Las listas, hasta 100 elementos por página (25 si no envías `limit`).
- Los comprobantes que emites cuentan en el cupo del plan, como los de la aplicación. Sin cupo, `409` [`QUOTA_EXCEEDED`](/api/errors/QUOTA_EXCEEDED).

## Páginas

Las listas (`/v1/documents`, `/v1/clients`, `/v1/products`) responden una página:

```json
{ "data": [ … ], "next": "eyJ…" }
```

Para la siguiente, repite la solicitud con `after` igual a `next`. En la última página, `next` es `null`. No construyas `next` tú mismo: es opaco y puede cambiar.

## Idempotencia

Una red que falla a medio camino deja una pregunta: ¿se emitió la factura? Envía un encabezado `Idempotency-Key` en cada `POST` y repite sin miedo:

```http
POST /v1/invoices
Idempotency-Key: pedido-48213
```

- La misma `Idempotency-Key` con el mismo cuerpo, en las 24 horas siguientes, devuelve la misma respuesta que la primera vez, sin emitir otra vez.
- La misma `Idempotency-Key` con otro cuerpo: `409` [`IDEMPOTENCY_CONFLICT`](/api/errors/IDEMPOTENCY_CONFLICT).
- Si la primera todavía se está procesando: `409` [`IDEMPOTENCY_IN_PROGRESS`](/api/errors/IDEMPOTENCY_IN_PROGRESS); espera un momento y repite.
- Una `Idempotency-Key` tiene de 1 a 100 caracteres: letras sin tilde ni ñ, números y símbolos como `-`, `_`, `.` o `:`. No admite espacios. Usa algo que identifique la operación en tu sistema, como el número de pedido (`pedido-1234`).

Si la primera falló de nuestro lado (`500`), la misma `Idempotency-Key` vuelve a intentarlo.

Además, `externalReference` guarda tu propia referencia en el comprobante (por ejemplo el número de pedido), para buscarlo después con `q`. No se envía al SRI.
