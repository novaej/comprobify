# Notas de crédito, guías y anulaciones

Las notas de crédito y las guías de remisión son módulos de tu plan. Además, cada punto de emisión que las vaya a emitir debe tenerlas activadas en sus [tipos de comprobante](empresa#tipos-de-comprobante-por-punto). Si el formulario dice que no tienes un punto de emisión habilitado, actívalas ahí.

## Notas de crédito

Una nota de crédito reduce lo que el cliente debe por una factura autorizada: una devolución, un descuento después de vender, un error en el valor.

1. Abre la factura y pulsa **Nota de crédito**.
2. Escribe el **Motivo**: se imprime en la nota, por ejemplo "devolución de mercadería".
3. En cada línea de la factura, elige qué acreditar:
   - **Devolución**: una cantidad del producto, a su precio. **Todo** acredita la línea completa.
   - **Descuento o ajuste**: solo un valor, sin devolver productos.

   Cada línea muestra lo que queda **Por acreditar**: una factura nunca se acredita por más de su valor, aunque tenga varias notas de crédito.
4. Si devolvieron mercadería, marca **Devolver los productos al inventario**. Cuando el SRI autorice la nota, las cantidades regresan al almacén de la factura, al costo con que salieron.
5. Pulsa **Emitir nota de crédito** y confírmalo.

La factura y la nota quedan enlazadas: cada una muestra a la otra.

Una nota de crédito necesita un comprador identificado: una factura a **Consumidor final** no puede tener nota de crédito.

## Guías de remisión

Una guía de remisión respalda el traslado de mercadería: de dónde sale, quién la lleva y a quién se entrega.

- Para la mercadería de una factura, abre la factura y pulsa **Guía de remisión**: la guía toma sus líneas y su destinatario.
- Para un traslado sin factura, en **Comprobantes** pulsa **Nueva guía**.

Completa el **Transporte**: el punto de partida, la identificación y el nombre del transportista, la **Placa**, y el **Inicio del transporte** y su **Fin**. El inicio no puede ser antes de hoy. Revisa el destinatario y las cantidades, y pulsa **Emitir guía de remisión**.

## Anular una factura

El SRI no recibe anulaciones por sistema: la factura se anula en su portal, **SRI en línea**, y después se marca aquí.

1. Anula la factura en SRI en línea. Hay un plazo: hasta el día 7 del mes siguiente a la emisión, o el siguiente día hábil si cae en feriado o descanso.
2. En Comprobify, abre la factura y pulsa **Anular**. El diálogo te recuerda el plazo.
3. Pulsa **Marcar como anulada**. Comprobify consulta al SRI y, si la factura ya figura anulada, la marca **Anulado**. Si había salido mercadería, regresa al inventario.

Si el SRI no responde, Comprobify te pide confirmar que la anulaste en el portal (**Confirmo que la anulé en el portal**).

Avisa al comprador que la anulaste: el SRI pide informarle y Comprobify todavía no lo hace por ti. Ver [Normativa del SRI](normativa-sri#anulacion-de-comprobantes).

Una factura a **Consumidor final** no se puede anular. Una factura anulada sigue contando en el cupo de tu plan.
