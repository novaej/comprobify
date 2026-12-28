# Conexión con IA (MCP)

Claude, ChatGPT y otros asistentes de IA pueden trabajar con Comprobify por medio de [MCP](https://modelcontextprotocol.io), el protocolo con el que un asistente usa herramientas de otro servicio. Consultan comprobantes, clientes, productos, cifras, cuentas por cobrar y existencias, y, si lo permites, emiten, anulan, registran cobros y ajustan existencias, siempre con una vista previa que confirmas antes.

Está incluido en el módulo **Conexión con IA** del plan de la empresa.

## Conectar un asistente

La dirección del servidor MCP es:

```
https://api.comprobify.com/mcp
```

Agrégala en tu asistente como un conector o servidor MCP remoto. Por ejemplo:

- **Claude** (claude.ai y la aplicación de escritorio): **Configuración → Conectores → Agregar conector personalizado**, con esa dirección.
- **Claude Code:** `claude mcp add --transport http comprobify https://api.comprobify.com/mcp`, y luego `/mcp` para iniciar sesión.
- **Otros asistentes:** donde agregan un servidor MCP remoto por HTTP con OAuth.

El asistente abre una ventana de Comprobify donde:

1. **Inicias sesión** con tu cuenta (y tu segundo factor, si lo tienes).
2. **Eliges la empresa** con la que trabajará: una por conexión. Las copias de pruebas aparecen como _Ambiente de pruebas_. Solo se ofrecen las empresas con Conexión con IA en su plan.
3. **Autorizas** lo que podrá hacer: **Consultar**, o **Consultar y realizar operaciones** (si el plan lo permite).

El asistente actúa **como tú**, con tus permisos y tus puntos de emisión: nunca puede hacer más que tú en la aplicación. Para conectarlo a otra empresa, conéctalo otra vez.

## Herramientas

Para consultar:

| Herramienta | Qué hace |
|---|---|
| `whoami` | La empresa, tu rol y si puedes operar. |
| `search_documents`, `get_document` | Buscar comprobantes y ver uno con sus líneas. |
| `search_clients`, `get_client` | Buscar clientes y ver uno. |
| `search_products`, `get_product` | Buscar productos y servicios y ver uno. |
| `dashboard` | Las cifras del panel: ventas de hoy y del mes, comprobantes por estado, productos más vendidos, cupo y vencimiento de la firma. |
| `receivables_aging` | Facturas por cobrar según su atraso. |
| `stock` | Existencias por producto y bodega. |

Para operar, con **Consultar y realizar operaciones**:

| Herramienta | Qué prepara |
|---|---|
| `preview_invoice` | Una factura, con el mismo cuerpo que [`POST /v1/invoices`](/api/emitir). |
| `preview_void` | La anulación de un comprobante autorizado, ya anulado en el portal del SRI. |
| `preview_payment` | Un cobro recibido de una factura. |
| `preview_stock_adjustment` | Una entrada o salida de existencias, con su motivo. |
| `confirm_action` | Hace lo que se preparó. |

## Vista previa y confirmación

Nada se emite ni cambia con una sola herramienta. Cada operación tiene dos pasos:

1. Una herramienta `preview_*` revisa los datos y devuelve lo que pasaría (el comprador, las líneas, los totales, el saldo o las existencias antes y después) con un `confirmationId`. Todavía no cambia nada.
2. El asistente te lo muestra, y solo cuando tú lo apruebas llama a `confirm_action` con ese `confirmationId`. Se hace exactamente lo que se mostró: el asistente no puede cambiar los datos entre un paso y otro.

Cada vista previa sirve una sola vez y vence a los 10 minutos ([`CONFIRMATION_USED`](/api/errors/CONFIRMATION_USED), [`CONFIRMATION_EXPIRED`](/api/errors/CONFIRMATION_EXPIRED)). En la **Actividad** de la empresa, lo que hizo un asistente dice «…, mediante Claude, …».

## Desconectar

- Cada persona ve y desconecta sus asistentes en **Cuenta → Asistentes conectados**.
- El propietario y los administradores ven los de todos los miembros en **Integraciones → Conexión con IA**, y pueden desconectar cualquiera.

Desconectar lo detiene en su siguiente pedido. También se detiene si dejas de ser miembro de la empresa o si el plan deja de incluir la Conexión con IA.

## Qué recibe el proveedor del asistente

Lo que devuelven las herramientas (comprobantes, nombres y datos de clientes, cifras) llega al proveedor del asistente, como cualquier otro texto de la conversación, y queda sujeto a sus condiciones. Conecta solo asistentes en los que confías, y elige **Consultar** si no necesitas que opere.

## Para desarrolladores

- **Transporte:** MCP por HTTP (_Streamable HTTP_), sin sesión.
- **Autorización:** OAuth 2.1 con PKCE. El servidor publica sus metadatos en `/.well-known/oauth-protected-resource/mcp` (RFC 9728), que apuntan al servidor de autorización en `https://app.comprobify.com/api/auth` (RFC 8414). Los clientes se registran solos (RFC 7591) o con un _Client ID Metadata Document_.
- **Alcances:** `mcp:read`, `mcp:write` (operar) y `offline_access` (renovar sin volver a pedir permiso).
- **Tokens:** el de acceso dura una hora y está atado a la dirección `/mcp`. Al vencer, el asistente pide otro con el de renovación, sin que la persona haga nada; cada renovación entrega también un token de renovación nuevo, que dura 30 días. Solo hay que conectarlo de nuevo si pasa 30 días sin usarse, o si se revoca.
- **Límite:** las solicitudes por minuto del plan, por cada conexión, como una [API key](/api/limites).
- **Respuestas:** cada herramienta devuelve JSON; un rechazo es un resultado con `isError: true` y `{ "error": "<código>", "message": "…" }`, con los mismos [códigos](/api/errors/) que la API.
