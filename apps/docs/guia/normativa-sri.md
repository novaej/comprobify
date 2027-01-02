---
title: Normativa del SRI sobre facturación electrónica
description: Qué pide cada resolución reciente del SRI sobre facturación electrónica en Ecuador (GTIN, RUC Proveedor, anulación, fecha de emisión), desde cuándo, qué hace Comprobify y qué te toca a ti.
---

# Normativa del SRI sobre facturación electrónica

Las resoluciones recientes del SRI que cambian cómo se emiten los comprobantes electrónicos: qué pide cada una, qué hace Comprobify y qué te toca a ti.

Última revisión: **1 de enero de 2027**, con la Ficha Técnica de Comprobantes Electrónicos versión 2.35.

| Tema | Desde | En Comprobify |
|---|---|---|
| [GTIN en cada producto](#gtin-en-cada-producto) | 1 de febrero de 2027 | Listo: tú escribes el código en el producto |
| [RUC Proveedor](#ruc-proveedor) | Septiembre de 2026 | Automático |
| [Envío el mismo día de la emisión](#envio-el-mismo-dia-de-la-emision) | 1 de enero de 2026 | Automático |
| [Anulación de comprobantes](#anulacion-de-comprobantes) | 1 de agosto de 2025 | Lo haces en SRI en línea y lo marcas aquí; avisas tú al comprador |
| [Placa en facturas de transporte](#placa-en-facturas-de-transporte) | 2026 | Todavía no disponible |

Esta página es un resumen y no reemplaza el texto de las resoluciones. Si tienes dudas sobre tu caso, consulta a tu contador.

## GTIN en cada producto

**Resolución [NAC-DGERCGC26-00000059](https://www.sri.gob.ec/o/sri-portlet-biblioteca-alfresco-internet/descargar?id=5d36b377-5858-4363-bc83-5e6a0f1fecc7&nombre=NAC-DGERCGC26-00000059.pdf)**, del 30 de diciembre de 2026.

**Qué pide.** Que cada línea de una factura o nota de crédito electrónica que vende un producto lleve su GTIN, el número del código de barras. Aplica a quienes venden productos de manera habitual.

- Desde el **1 de febrero de 2027**, para los productos que ya lo tienen.
- Desde el **1 de julio de 2027**, para los que no lo tenían: hay plazo hasta el 30 de junio para incorporarlo.

No se exige para:

- productos sujetos a los mecanismos de trazabilidad del SRI;
- combustibles líquidos derivados de hidrocarburos y biocombustibles;
- los materiales de construcción de la resolución NAC-DGERCGC24-00000013;
- lo que venden los contribuyentes RIMPE negocio popular;
- lo que elaboran artesanos calificados;
- bienes que por su naturaleza no pueden llevarlo.

La regla habla de productos, no de servicios.

**Qué hace Comprobify.** Incluye el código en cada línea que vende el producto, también en las facturas de una orden de venta o de un lote, y en sus notas de crédito. La ficha técnica vigente todavía no dice en qué campo va; mientras el SRI lo publica, sale en el código auxiliar. Si cambia, actualizaremos Comprobify y esta página.

**Qué te toca a ti.** Escribir el GTIN en el **código auxiliar** de cada producto, uno por uno o [importando tu lista](productos-clientes#importar-y-exportar-con-csv). Comprobify no te avisa si falta. Si revendes un producto sin cambiarlo, usa el GTIN que trae; pedirlo le corresponde al fabricante o al importador. [Más sobre el GTIN](productos-clientes#gtin-el-codigo-de-barras).

## RUC Proveedor

**Resolución [NAC-DGERCGC26-00000027](https://www.sri.gob.ec/o/sri-portlet-biblioteca-alfresco-internet/descargar?id=c972f679-0a6b-4eb7-8691-5e37f86bced3&nombre=NAC-DGERCGC26-00000027.pdf)**, del 27 de julio de 2026, y Anexo 26 de la ficha técnica.

**Qué pide.** Que cada comprobante electrónico lleve, en la información adicional, el RUC del proveedor del sistema con que se emite. Hubo 60 días calendario para adaptarse, desde su publicación en el Registro Oficial. También pide a los proveedores de estos sistemas registrar su actividad en el RUC.

**Qué hace Comprobify.** Agrega **RUC Proveedor** a todos tus comprobantes, en el XML y en el RIDE.

**Qué te toca a ti.** Nada. El registro como proveedor le corresponde a quien ofrece el sistema, no a quien factura con él.

## Envío el mismo día de la emisión

**Resolución NAC-DGERCGC25-00000014**, del 27 de junio de 2025, reformada por la **NAC-DGERCGC25-00000017**, del 29 de julio de 2025.

**Qué pide.** Desde el **1 de enero de 2026** ya no existe el plazo de cuatro días hábiles para enviar un comprobante al SRI después de generarlo.

**Qué hace Comprobify.** Emite con la fecha del día y envía al SRI en segundos. Si el SRI no responde, reintenta durante el día y, si hace falta, [lo re-emite al día siguiente](estados-sri#cuando-el-sri-no-responde) con la fecha nueva y el mismo número.

**Qué te toca a ti.** Emitir la factura el día de la venta. Si un comprobante de fin de mes queda sin enviar, Comprobify te pide decidir antes de re-emitirlo, porque pasaría al mes siguiente.

## Anulación de comprobantes

Las mismas resoluciones, **NAC-DGERCGC25-00000014** y **NAC-DGERCGC25-00000017**, para los comprobantes emitidos desde el **1 de agosto de 2025**.

**Qué piden.**

- Un comprobante se anula en línea hasta el **día 7 del mes siguiente** a su emisión. Si ese día es feriado o de descanso, hasta el siguiente día hábil.
- Pasado ese plazo, una factura solo se corrige con una **nota de crédito**.
- Una factura a **consumidor final** no se puede anular ni tener nota de crédito.
- Anular una nota de crédito o una retención necesita que el receptor lo acepte, en 5 días hábiles. Si no responde, el comprobante sigue siendo válido. Hay excepciones, como los receptores con identificación del exterior.
- El emisor debe **informar al receptor** cuando cambia el estado de un comprobante.

**Qué hace Comprobify.** Te recuerda la fecha límite, consulta al SRI antes de marcar un comprobante como **Anulado**, y no deja anular ni acreditar una factura a consumidor final.

**Qué te toca a ti.** Anular en **SRI en línea**, porque el SRI no recibe anulaciones desde otros sistemas, y después [marcarla en Comprobify](otros-comprobantes#anular-una-factura). **Avisa también al comprador**: Comprobify todavía no le envía ese aviso.

## Placa en facturas de transporte

**Resolución [NAC-DGERCGC26-00000024](https://www.sri.gob.ec/o/sri-portlet-biblioteca-alfresco-internet/descargar?id=dcd1c43e-1384-4ca1-8e1f-a80c27aa4681&nombre=NAC-DGERCGC26-00000024.pdf)**, del 10 de julio de 2026, y Anexo 25 de la ficha técnica.

**Qué pide.** Que las operadoras de transporte terrestre comercial, excepto taxis, pongan en sus facturas la placa del vehículo que prestó el servicio. Tuvieron 90 días para adaptarse, desde su publicación en el Registro Oficial.

**Qué hace Comprobify.** Todavía no incluye la placa en las facturas. Si tu empresa es una operadora de transporte, [escríbenos](https://comprobify.com/es/support) antes de empezar a facturar.

**Qué te toca a ti.** Nada, si no eres una operadora de transporte. Las guías de remisión no cambian con esta regla: ya llevan la placa.
