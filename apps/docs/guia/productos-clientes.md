# Productos, clientes y proveedores

## Productos y servicios

En **Productos**, pulsa **Nuevo producto**:

- **Código** (único en tu empresa) y **descripción**.
- **Código auxiliar**, opcional. Si el producto tiene GTIN, escríbelo aquí ([más abajo](#gtin-el-codigo-de-barras)).
- Si es un **bien** o un **servicio**.
- El **precio** sin IVA, el **costo** y la tarifa de **IVA**.
- **Controla inventario**, para los bienes cuyas existencias llevas en Comprobify, con su unidad. Un servicio no lleva inventario.
- Hasta tres **detalles adicionales**, que salen en el comprobante, por ejemplo "Origen: Loja".

Un producto que ya no vendes se **desactiva**: deja de ofrecerse al facturar, pero sigue en tus comprobantes y reportes. Puedes reactivarlo cuando quieras. Nada se borra.

### GTIN (el código de barras)

El GTIN es el número del código de barras de un producto. La resolución NAC-DGERCGC26-00000059 del SRI pide incluirlo en cada línea de las facturas y notas de crédito que venden bienes:

- Desde el **1 de febrero de 2027**, para los productos que ya lo tienen.
- Desde el **1 de julio de 2027**, para los que no lo tenían: hay plazo hasta el 30 de junio para incorporarlo.

Lo solicita y lo coloca el fabricante o el importador. Si revendes el producto sin cambiarlo, usas ese mismo número. No se pide para servicios ni para los bienes que exceptúa el artículo 5 de la resolución, como los que por su naturaleza no pueden llevarlo. Si tienes dudas sobre tu caso, consulta a tu contador.

En Comprobify, escríbelo en el **código auxiliar** del producto, o en la columna `codigo_auxiliar` al importar tu lista. Sale en cada factura que lo venda, también en las de una orden de venta o de un lote, y en sus notas de crédito. El SRI todavía no publica la ficha técnica con el detalle de este requisito; si cambia algo, actualizaremos esta página.

## Clientes

En **Clientes**, pulsa **Nuevo cliente**: su tipo y número de identificación (cédula, RUC, pasaporte o identificación del exterior), nombre o razón social, correo, teléfono, dirección y sus días de crédito. Comprobify revisa que la cédula o el RUC sean válidos.

También puedes crear o corregir un cliente mientras facturas: los cambios se guardan al emitir la factura.

Si una persona te pide que borres sus datos, escribe a soporte con su identificación. Comprobify anonimiza al cliente o proveedor: queda sin nombre, identificación ni datos de contacto, desactivado, y lo que lo usó conserva su historia. No se puede si figura en un comprobante autorizado, que se conserva por el período tributario.

## Proveedores

En **Proveedores**, pulsa **Nuevo proveedor**. Los usas en tus [órdenes de compra](compras).

## Buscar y ordenar

En las tres listas, escribe en el buscador y la lista cambia sola. Filtra por estado (activos, inactivos o todos) y, en productos, por tipo. Pulsa un encabezado para ordenar; otra vez para invertir el orden.

## Importar y exportar con CSV

Para cargar muchos productos o clientes de una vez, por ejemplo desde otro sistema:

1. Pulsa **Importar CSV** y luego **Descargar plantilla**. Ábrela en Excel: tiene las columnas y dos filas de ejemplo.
2. Reemplaza los ejemplos por tus datos y guarda el archivo como **CSV** o **CSV UTF-8**.
3. Pulsa **Importar CSV** y elige el archivo.

Una fila con un código que ya existe actualiza ese producto; una con un código nuevo lo crea.

La importación es todo o nada: si una línea tiene un problema, no se importa ninguna, y Comprobify te dice qué línea y qué columna revisar. Corrige el archivo y vuelve a importarlo.

**Exportar CSV** descarga la lista completa de productos o de clientes, lista para abrir en Excel, con decimales con coma.
