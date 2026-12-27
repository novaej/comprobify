# Webhooks

Un webhook le avisa a tu sistema, al momento, cuando algo cambia: Comprobify envía un `POST` con JSON a una dirección tuya. Así no necesitas consultar el estado de cada comprobante.

## Cómo funciona

**Lo que hace Comprobify:**

- Cuando ocurre un evento que elegiste, envía un `POST` a tu dirección con un JSON pequeño: qué pasó y a qué comprobante.
- Firma cada aviso con tu secreto, para que puedas comprobar que viene de nosotros y que nadie lo cambió.
- Si tu sistema no responde `2xx`, reintenta durante unas 21 horas, y guarda cada intento para que lo revises.

**Lo que hace tu sistema**, en la dirección que nos das:

1. Recibir el `POST` y leer el cuerpo tal como llegó, sin interpretarlo todavía.
2. [Verificar la firma](#verificar-la-firma) con el secreto, y rechazar con `401` el aviso que no pase.
3. Ignorar el aviso si ya procesaste ese `webhook-id`: un aviso puede llegar dos veces.
4. Guardarlo y responder `200` enseguida, en menos de 10 segundos.
5. Después, hacer lo que necesites: marcar el pedido como facturado, consultar el comprobante con `GET /v1/documents/{data.id}`, avisar a tu equipo.

Hay un [ejemplo completo](#un-endpoint-completo) más abajo.

## Crear un webhook

En **Integraciones → Webhooks → Nuevo webhook**:

1. La **dirección**: HTTPS, pública en internet, en el puerto 443, por ejemplo `https://mi-erp.com/webhooks/comprobify`.
2. Los **eventos** que quieres recibir, o todos.

Al crearlo se muestra el **secreto de firma** (`whsec_…`) una sola vez: guárdalo en tu sistema. Como las API keys, un webhook es de la copia en la que lo creas: en **Pruebas** recibe los eventos de la copia de pruebas; en **Producción**, los de tus comprobantes reales.

**Enviar prueba** manda un evento `webhook.test` para comprobar que tu sistema lo recibe y verifica la firma.

## Eventos

| Evento | Cuándo |
|---|---|
| `document.authorized` | El SRI autorizó un comprobante. |
| `document.not_authorized` | El SRI lo recibió pero no lo autorizó. |
| `document.returned` | El SRI lo devolvió por un error en sus datos. |
| `document.voided` | Se registró su anulación. |
| `document.reissued` | Se re-emitió con la fecha de hoy y una clave de acceso nueva; trae `previousAccessKey`. |
| `document.email_delivered` | El correo al comprador llegó; trae `emailAt`. |
| `document.email_bounced` | El correo al comprador rebotó; trae `emailAt`. |
| `batch.completed` | Terminó un lote de facturación masiva; trae `id` y `totalItems`. |

Pueden agregarse eventos nuevos; ignora los que no conoces.

## Qué llega

```http
POST /webhooks/comprobify HTTP/1.1
Content-Type: application/json
User-Agent: Comprobify-Webhooks/1
webhook-id: 01a2b3c4-…
webhook-timestamp: 1766700000
webhook-signature: v1,K5oZfzN95Z9UVu1EsfQmfVNQhnkZ2pj9o9NDN/H/pI4=
```

```json
{
  "id": "01a2b3c4-…",
  "type": "document.authorized",
  "createdAt": "2026-12-25T22:40:00.000Z",
  "data": {
    "id": "01a2a83c-e12f-74bd-8471-893c52a07936",
    "type": "01",
    "number": "001-001-000000123",
    "accessKey": "2512202601179001234500110010010000001231234567813",
    "status": "AUTHORIZED",
    "issueDate": "2026-12-25",
    "total": "354.20",
    "externalReference": "PED-48213"
  }
}
```

El aviso es pequeño a propósito: dice qué cambió, sin datos del comprador ni líneas. Para el resto, consulta `GET /v1/documents/{data.id}` con tu API key.

## Verificar la firma

Cada aviso va firmado según [Standard Webhooks](https://www.standardwebhooks.com/): `webhook-signature` es `v1,` y el HMAC-SHA256 en base64 de `webhook-id.webhook-timestamp.cuerpo`, usando como llave del HMAC el secreto sin `whsec_`, decodificado de base64. Verifícala siempre, con el cuerpo exacto que llegó (antes de interpretarlo como JSON), y rechaza los avisos de más de 5 minutos, para que nadie pueda repetir uno capturado.

En Node.js:

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verify(secret, headers, rawBody) {
  const id = headers['webhook-id'];
  const timestamp = Number(headers['webhook-timestamp']);
  if (!id || !Number.isInteger(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const mac = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest('base64');
  const expected = Buffer.from(`v1,${mac}`);
  return (headers['webhook-signature'] ?? '').split(' ').some((given) => {
    const candidate = Buffer.from(given);
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  });
}
```

Las librerías de Standard Webhooks para otros lenguajes (Python, PHP, Go, Java, C#…) hacen lo mismo con `Webhook(secret).verify(body, headers)`.

### Cambiar el secreto

**Cambiar secreto** muestra uno nuevo. Durante 24 horas firmamos con los dos, el nuevo y el anterior, separados por un espacio en `webhook-signature`: acepta el aviso si coincide cualquiera de ellos, y cambia el secreto en tu sistema dentro de ese plazo.

## Un endpoint completo

En Node.js con Express, usando la función `verify` de arriba. Las funciones `yaProcesado`, `guardar` y `procesar` son tuyas: dependen de tu base de datos y de lo que haga tu sistema.

```js
import express from 'express';

const app = express();
const secret = process.env.COMPROBIFY_WEBHOOK_SECRET; // whsec_…

// express.raw deja el cuerpo exacto, que es lo que se firmó.
app.post('/webhooks/comprobify', express.raw({ type: 'application/json' }), async (req, res) => {
  const body = req.body.toString('utf8');
  if (!verify(secret, req.headers, body)) return res.sendStatus(401);

  const id = req.headers['webhook-id'];
  if (await yaProcesado(id)) return res.sendStatus(200);

  await guardar(id, JSON.parse(body));
  res.sendStatus(200);
});

// Fuera de la solicitud, por ejemplo cada minuto o con una cola.
async function procesar(aviso) {
  switch (aviso.type) {
    case 'document.authorized':
      // aviso.data.externalReference es la referencia que enviaste al emitir.
      break;
    case 'document.returned':
    case 'document.not_authorized':
      // Revisa el comprobante en Comprobify: el motivo está en su historial.
      break;
    default:
    // webhook.test y los eventos que no conoces: no hacer nada.
  }
}
```

## Responder

Responde con un estado `2xx` en menos de 10 segundos. Cualquier otro estado, una redirección o una espera más larga cuentan como fallo. Si tienes trabajo largo que hacer, guarda el aviso, responde `200` y procésalo después.

Un mismo aviso puede llegar más de una vez (un reintento después de un tiempo de espera, o un **Reenviar**). Usa `webhook-id`, que se mantiene igual, para ignorar los que ya procesaste.

## Reintentos

Si un intento falla, se reintenta después de 1 minuto, 5 minutos, 30 minutos, 2 horas, 6 horas y 12 horas: 7 intentos en unas 21 horas. Los avisos pueden llegar en otro orden que el de los cambios: guíate por `status` y, si dudas, consulta el comprobante.

En la página del webhook ves cada envío con sus intentos, el estado HTTP que respondió tu sistema y el tiempo que tardó, y puedes **Reenviar** uno.

Si un webhook falla todo durante tres días, lo desactivamos y te avisamos. Cuando tu sistema esté bien, actívalo de nuevo: los eventos de mientras estuvo desactivado no se envían, así que consulta `GET /v1/documents` para ponerte al día.
