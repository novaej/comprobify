# Emitir comprobantes

Emitir es un paso con dos tiempos:

1. **Tu solicitud** (`POST /v1/invoices`, `/v1/credit-notes` o `/v1/delivery-guides`) valida los datos, toma el número, firma el XML y lo deja en cola para el SRI, todo en una transacción. Responde `202` con el comprobante en estado `SIGNED`.
2. **El SRI** lo recibe y lo autoriza después, por lo general en segundos. Te enteras por un [webhook](/api/webhooks) (`document.authorized`) o consultando `GET /v1/documents/{id}`.

Si el SRI no responde, no es un error de tu solicitud: el comprobante ya está numerado y firmado, y Comprobify lo envía cuando el SRI vuelve.

## Una factura

```bash
curl https://api.comprobify.com/v1/invoices \
  -H "Authorization: Bearer cpk_test_..." \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: pedido-48213" \
  -d '{
    "issuePoint": "001-001",
    "buyer": {
      "idType": "05",
      "identification": "1710034065",
      "name": "María López Andrade",
      "emails": ["maria@example.com"]
    },
    "lines": [
      { "code": "MESA-01", "name": "Mesa de comedor", "quantity": "2", "unitPrice": "150.00", "ivaRateCode": "4" },
      { "code": "ENVIO", "name": "Entrega a domicilio", "quantity": "1", "unitPrice": "10.00", "discount": "2.00", "ivaRateCode": "4" }
    ],
    "payments": [{ "method": "20", "amount": "354.20" }],
    "externalReference": "PED-48213"
  }'
```

- **Punto de emisión:** `issuePoint` (`"001-001"`) o `issuePointId`. Si la API key puede usar uno solo, puedes omitirlo.
- **Comprador:** `buyer` con sus datos, `clientId` de un cliente que ya existe, o nada para consumidor final. Con `buyer`, el cliente se busca por su identificación y se crea o se actualiza (necesita `clients.manage`). `idType` es la tabla del SRI: `04` RUC, `05` cédula, `06` pasaporte, `08` identificación del exterior.
- **Líneas:** `quantity` y `unitPrice` hasta 6 decimales, `discount` un monto (no un porcentaje). `ivaRateCode` es el código de IVA del SRI: `4` es 15 %, `0` es 0 %. Los totales los calcula Comprobify; no se envían.
- **Pagos:** `method` es la forma de pago del SRI (`01` sin utilización del sistema financiero, es decir efectivo; `20` otros con utilización del sistema financiero, `19` tarjeta de crédito…) y la suma debe ser el total con IVA, o la respuesta es [`PAYMENTS_TOTAL_MISMATCH`](/api/errors/PAYMENTS_TOTAL_MISMATCH). Para crédito, `term` y `termUnit` (`"dias"` o `"meses"`).

Los códigos con sus nombres están en `GET /v1/catalogs/{catálogo}`: `id-types`, `tax-rates`, `payment-methods` y `document-types`.

La respuesta es el comprobante: su `id`, `number` (`001-001-000000123`), `accessKey` (49 dígitos), `status`, los totales y las líneas.

## Una nota de crédito

Acredita una factura autorizada, por su `id` o su clave de acceso:

```json
{
  "invoice": "0612202601179001234500110010010000001231234567813",
  "reason": "Devolución de una mesa",
  "lines": [{ "sourcePosition": 1, "quantity": "1" }],
  "returnStock": true
}
```

Cada línea dice qué línea de la factura acredita, por su posición desde 1. `kind: "RETURN"` (por defecto) devuelve mercadería: cantidad al precio de la factura, y con `returnStock` vuelve al inventario cuando el SRI la autoriza. `kind: "AMOUNT"` acredita solo un valor (un descuento posterior) y necesita `unitPrice`.

## Una guía de remisión

`POST /v1/delivery-guides` lleva el transportista, las fechas del traslado, la placa y uno o más destinatarios, cada uno con lo que recibe. Con `invoice`, la guía acompaña esa factura; sin ella, es un traslado sin venta. Los campos completos están en la [referencia](/api/referencia#post-v1-delivery-guides).

## Seguir el estado

| `status` | Significa | Qué hacer |
|---|---|---|
| `SIGNED`, `PENDING_SEND` | Firmado y en camino al SRI. | Esperar. |
| `RECEIVED` | El SRI lo tiene y está por autorizarlo; puede tardar hasta 24 horas. | Esperar. |
| `AUTHORIZED` | Autorizado: tiene validez tributaria. El comprador recibe el RIDE y el XML por correo. | Nada. Descarga el RIDE o el XML si los necesitas. |
| `RETURNED`, `NOT_AUTHORIZED` | El SRI lo rechazó por sus datos. Su mensaje está en el **Historial** del comprobante, en la aplicación. | Corregirlo en la aplicación (**Corregir**): se reenvía con el mismo número. |
| `SEND_FAILED` | El SRI no respondía. | Nada: se reintenta solo, y al día siguiente se re-emite. |
| `VOIDED` | Anulado. | Nada. |

Cuando un comprobante se **re-emite** al día siguiente porque el SRI no lo recibió, cambia su fecha y su clave de acceso, pero no su número ni su `id`. Por eso conviene guardar el `id`: el evento `document.reissued` trae la clave nueva y `previousAccessKey`, y el comprobante lista sus claves anteriores en `previousAccessKeys`.

## Después de emitir

- `GET /v1/documents/{id}/ride`: el RIDE en PDF, cuando está autorizado.
- `GET /v1/documents/{id}/xml`: el XML autorizado, o el firmado mientras no lo está.
- `POST /v1/documents/{id}/email`: reenviar el comprobante al comprador.
- `POST /v1/documents/{id}/void`: registrar una anulación. El SRI anula solo en su portal, **SRI en línea**: anúlalo allí primero; Comprobify lo comprueba con el SRI y lo registra.

En todas, `{id}` puede ser el `id` o la clave de acceso.
