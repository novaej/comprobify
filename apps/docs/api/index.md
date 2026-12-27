# API de Comprobify

La API conecta tu sistema (un ERP, una tienda en línea, un script) con Comprobify: emite facturas, notas de crédito y guías de remisión, consulta comprobantes, clientes y productos, y descarga el RIDE y el XML. Los webhooks le avisan a tu sistema cuando el SRI responde, y los [asistentes de IA](/api/asistentes) trabajan con Comprobify por medio de MCP.

Está incluida en los planes **Integración** y, en los demás planes de pago, como el complemento **Integración API**.

## Lo esencial

- **Dirección base:** `https://app.comprobify.com/v1`. Todas las rutas de esta documentación empiezan en `/v1`.
- **Autenticación:** una API key en cada solicitud, `Authorization: Bearer cpk_…`. Ver [autenticación](/api/autenticacion).
- **Pruebas y producción:** una API key `cpk_test_` actúa sobre la copia de pruebas de la empresa, que habla con el ambiente de pruebas del SRI; una `cpk_live_`, sobre la empresa real. Integra con `cpk_test_` y cambia la API key al pasar a producción: nada más cambia.
- **JSON:** los cuerpos y las respuestas son JSON en UTF-8. Los montos y cantidades van como texto (`"11.50"`): un número JSON se rechaza, para no perder decimales. Las fechas son `AAAA-MM-DD`, en hora de Ecuador; los instantes, ISO 8601 en UTC.
- **Emitir es asíncrono:** responde `202` con el comprobante firmado y en cola; el SRI lo autoriza después. Ver [emitir comprobantes](/api/emitir).
- **Errores:** _problems_ JSON con un `code` estable. Ver [errores](/api/errors/).
- **Límites:** solicitudes por minuto según el plan, e `Idempotency-Key` para repetir sin duplicar. Ver [límites e idempotencia](/api/limites).

## Primera solicitud

```bash
curl https://app.comprobify.com/v1/me \
  -H "Authorization: Bearer cpk_test_..."
```

Responde con tres cosas:

- `company`: la empresa sobre la que actúa la API key (su `id`, RUC y nombre) y si es la real (`live: true`) o su copia de pruebas.
- `key`: la API key que enviaste: su nombre, sus primeros caracteres (`prefix`), sus permisos (`scopes`) y cuándo vence.
- `issuePoints`: los puntos de emisión que la API key puede usar, con los tipos de comprobante que emite cada uno.

```json
{
  "company": { "id": "…", "ruc": "1790012345001", "legalName": "Mi Empresa S.A.", "tradeName": null, "live": false },
  "key": { "id": "…", "name": "ERP Bodega", "prefix": "cpk_test_Ab1", "scopes": ["documents.read", "documents.issue"], "expiresAt": null },
  "issuePoints": [{ "id": "…", "code": "001-001", "branchName": "Matriz", "documentTypes": ["01", "04", "06"] }]
}
```

## Qué hay en la API

| | |
|---|---|
| [Referencia](/api/referencia) | Cada endpoint con sus parámetros, cuerpo y respuesta, generada del documento OpenAPI. |
| [Emitir comprobantes](/api/emitir) | Facturas, notas de crédito y guías, con ejemplos, y cómo seguir su estado. |
| [Webhooks](/api/webhooks) | Los eventos, la firma y los reintentos. |
| [Asistentes de IA](/api/asistentes) | Conectar Claude, ChatGPT u otro asistente por MCP. |
| [Errores](/api/errors/) | El formato y cada código. |

El documento OpenAPI 3.1 completo está en [`/v1/openapi.json`](https://app.comprobify.com/v1/openapi.json), para generar un cliente o importarlo en Postman o Insomnia.
