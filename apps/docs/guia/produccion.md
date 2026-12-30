# Pasar a producción

Mientras practicas, trabajas en **Pruebas**, la copia de pruebas de tu empresa: sus comprobantes van al ambiente de pruebas del SRI y no tienen validez tributaria. Cuando estés listo para facturar de verdad, pásala a producción. Solo el propietario puede hacerlo.

## Pruebas y Producción: dos copias de tu empresa

Tu empresa tiene dos lados, y el selector **Producción** / **Pruebas** del menú cambia entre ellos. No cambia solo el ambiente del SRI: cambia de copia, con todos sus datos.

| | **Pruebas** | **Producción** |
|---|---|---|
| Qué es | Una copia aparte para practicar y ensayar | Tu empresa real |
| Comprobantes | Van al ambiente de pruebas del SRI, sin validez tributaria, y no consumen tu cupo | Van al SRI de producción, con validez tributaria, y cuentan en tu cupo |
| Clientes, productos, proveedores | Los suyos | Los suyos |
| Inventario, pedidos, órdenes de compra, cobros, reportes | Los suyos | Los suyos |
| API keys | Las de prueba (`cpk_test_`) | Las reales (`cpk_live_`) |

Después de pasar a producción, solo el propietario, los administradores y quienes tengan **Puede usar Pruebas** cambian a **Pruebas** ([quién puede usar Pruebas](usuarios#quien-puede-usar-pruebas)).

Cada persona elige su lado: si cambias a **Pruebas**, nadie más cambia. Pero el lado es el de tu sesión, no el de cada pestaña: si cambias en una pestaña, las otras que tengas abiertas te piden **Actualizar** antes de guardar nada, para que nada quede del lado que no estabas viendo.

Lo que creas en un lado no aparece en el otro. Los dos comparten las personas y sus roles, el plan, la firma electrónica, los establecimientos y puntos de emisión, y la configuración de la empresa: un cambio en esos se aplica a los dos.

Los datos solo pasan de un lado al otro en dos momentos: al **pasar a producción**, tus productos, clientes, proveedores y plantillas de pruebas se copian a la empresa real (una vez), y al **restablecer la copia de pruebas**, que la vacía y copia en ella los de la empresa real.

En **Pruebas** verás siempre una franja amarilla arriba (**Copia de pruebas · SRI de pruebas**), el aviso **Estás en la copia de pruebas de tu empresa**, y **[Pruebas]** al inicio de la pestaña del navegador.

## Antes de empezar

- Revisa tus [datos tributarios](empresa#datos-tributarios), tus establecimientos y puntos de emisión.
- Si aparece, acepta los documentos legales.
- Ten tus productos, clientes y proveedores listos en **Pruebas**: se copian a la empresa real.
- Si ya facturabas en otro sistema, ten a mano el último número que usaste en cada punto de emisión.

## Pasar a producción

1. En el **Panel**, pulsa **Pasar a producción**.
2. Revisa el siguiente número de cada tipo de comprobante en cada punto de emisión. Si vienes de otro sistema, súbelo para continuar donde lo dejaste, sin repetir números.
3. Deja marcado **Llevar tus datos de pruebas** para copiar tus productos, clientes, proveedores y plantillas.
4. Marca **Entiendo que este paso no se puede deshacer** y pulsa **Pasar a producción**.

Tu empresa queda en **Producción**: el menú dice **SRI Producción**, y la franja amarilla y el **[Pruebas]** de la pestaña desaparecen. Tus comprobantes desde ahora tienen validez tributaria y cuentan en el cupo de tu plan.

Los comprobantes y el inventario de pruebas no se copian: la empresa real empieza su inventario con sus propios [saldos iniciales](inventario#empezar-saldos-iniciales).

## La copia de pruebas sigue ahí

Después de pasar a producción, cambias entre **Producción** y **Pruebas** con el selector de empresa. Usa **Pruebas** para ensayar algo sin afectar tus comprobantes reales, por ejemplo cuando sumas un tipo de comprobante o una persona nueva aprende.

## Restablecer la copia de pruebas

Para empezar la copia de pruebas de cero, en **Pruebas** ve a **Empresa** → **Restablecer la copia de pruebas** y escribe el RUC para confirmar. Se borran sus comprobantes, pedidos e inventario de prueba; se copian de nuevo los productos y clientes de la empresa real, y su numeración vuelve a 1. La empresa real no cambia.
