# Autenticación

Cada solicitud lleva una API key en el encabezado `Authorization`:

```http
Authorization: Bearer cpk_live_7Hq2…
```

Una solicitud sin API key, o con una revocada, vencida o desconocida, recibe `401` con el código [`UNAUTHENTICATED`](/api/errors/UNAUTHENTICATED).

## Crear una API key

El propietario o un administrador crea las API keys en **Integraciones → API keys → Nueva API key**:

1. Un **nombre** para reconocerla, por ejemplo «ERP Bodega».
2. Sus **permisos**: _Solo consultar_, _Emitir comprobantes_, _Todo lo que permite la API_, o los que elijas.
3. Opcional: los **puntos de emisión** que puede usar (sin marcar, todos los tuyos) y una fecha de **vencimiento**.

La API key se muestra **una sola vez**: cópiala y guárdala en el sistema que la usará. Comprobify guarda solo una huella; si la pierdes, revócala y crea otra. Lo que se haga con una API key queda en la **Actividad** de la empresa a nombre de la API key.

Una API key se crea en la copia que tienes abierta: en **Pruebas**, una `cpk_test_` que actúa sobre la copia de pruebas; en **Producción**, una `cpk_live_` que emite comprobantes con validez tributaria. Las API keys de producción se crean después de pasar a producción.

## Permisos

| Permiso | Permite |
|---|---|
| `documents.read` | Listar y ver comprobantes, descargar el RIDE y el XML. |
| `documents.issue` | Emitir facturas, notas de crédito y guías, y reenviar el comprobante al comprador. |
| `documents.void` | Registrar la anulación de un comprobante. |
| `clients.read` | Listar y ver clientes. |
| `clients.manage` | Al emitir con `buyer`: crear el cliente si no existe, y actualizarlo con esos datos si existe. Sin él, emite solo a clientes que ya existen. |
| `catalog.read` | Listar y ver productos y servicios. |
| `catalog.manage` | Reservado para crear y editar productos; hoy ningún endpoint lo usa. |

Una API key nunca tiene más permisos que la persona que la creó. Un endpoint sin el permiso responde `403` [`FORBIDDEN`](/api/errors/FORBIDDEN); la [referencia](/api/referencia) dice cuál necesita cada uno. `GET /v1/me` y los catálogos del SRI no necesitan ninguno.

## Revocar

**Revocar** detiene la API key en su siguiente solicitud y no se puede deshacer. Hazlo en cuanto sospeches que alguien más la conoce. En la lista ves el último uso de cada API key y sus solicitudes de los últimos 30 días.

## Buenas prácticas

- Una API key por sistema, con solo los permisos que necesita, para poder revocar una sin detener las otras.
- Guárdala como un secreto (variables de entorno, un gestor de secretos), nunca en el código ni en el navegador: la API no acepta solicitudes desde páginas web de terceros.
- Comprueba con `GET /v1/me` a qué empresa y copia pertenece antes de emitir.
