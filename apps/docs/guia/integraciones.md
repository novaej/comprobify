# Integraciones

**Integraciones** conecta tus otros sistemas con Comprobify: tu ERP, tu tienda en línea, tu sistema contable. Lo ven el propietario y los administradores, en las empresas cuyo plan incluye **Integración API** o **Conexión con IA**.

Lo que pongas aquí es de la copia que tienes abierta: en **Pruebas**, API keys y webhooks que solo tocan la copia de pruebas; en **Producción**, los de tu empresa real. Prueba primero en **Pruebas**.

## API keys

Una API key deja que otro sistema use la [API](/api/) a nombre de la empresa: emitir comprobantes, consultarlos, descargar el RIDE.

1. Pulsa **Nueva API key**.
2. Dale un **nombre** que diga qué sistema la usará, por ejemplo «Tienda en línea».
3. Elige sus **permisos**: _Solo consultar_, _Emitir comprobantes_, _Todo lo que permite la API_ o _Elegir permisos_. Dale solo lo que necesita.
4. Opcional: limita los **puntos de emisión** que puede usar, y pon una fecha de **vencimiento**.
5. Pulsa **Crear API key**, cópiala y entrégala a quien configura el otro sistema.

La API key se muestra **una sola vez**. Si se pierde, **Revócala** y crea otra. Revocar la detiene de inmediato y no se puede deshacer.

En la lista ves cuándo se usó cada API key por última vez y cuántas solicitudes hizo en 30 días. Lo que se haga con una API key aparece en **Actividad** con su nombre.

## Webhooks

Un webhook avisa a tu otro sistema, al momento, cuando un comprobante cambia: cuando el SRI lo autoriza, lo devuelve o no lo autoriza, cuando se anula, o cuando el correo al comprador llega o rebota.

1. Pulsa **Nuevo webhook**.
2. Escribe la **dirección** donde tu sistema recibe los avisos (empieza con `https://`). Quien programó tu sistema te la da.
3. Elige los **eventos**, o **Todos los eventos**.
4. Pulsa **Crear webhook** y entrega el **secreto de firma** a quien configura tu sistema: con él comprueba que cada aviso es de Comprobify. Se muestra una sola vez.

En la página de cada webhook:

- **Enviar prueba** manda un aviso de prueba.
- **Envíos** lista cada aviso, si llegó y cuántos intentos tomó; **Reenviar** manda uno otra vez.
- **Cambiar secreto** da uno nuevo; el anterior sigue valiendo 24 horas.
- **Desactivar** y **Activar** lo detienen o lo reanudan; **Eliminar** lo quita.

Si tu sistema no responde durante tres días, desactivamos el webhook y te avisamos. Cuando el sistema esté bien, actívalo de nuevo.

## Conexión con IA

En **Conexión con IA** ves los asistentes (Claude, ChatGPT y otros) que los miembros conectaron a esta empresa: quién lo conectó, si solo consulta o también opera, y desde cuándo. **Desconectar** detiene cualquiera. Cada persona conecta los suyos desde su asistente: ver [Asistentes conectados](/guia/asistentes).

## Para quien programa

La documentación técnica está en la [API de Comprobify](/api/): autenticación, cómo emitir, los webhooks y su firma, y la referencia de cada endpoint.
