# Acuerdo de Procesamiento de Datos (DPA) — Comprobify

Este Acuerdo de Procesamiento de Datos ("DPA") complementa los Términos de Servicio y se celebra entre **{{operador.nombre}}**, persona natural con RUC **{{operador.ruc}}**, titular de la plataforma Comprobify (en adelante, "Comprobify" o "el Encargado"), y **{{cliente.razonSocial}}**, RUC **{{cliente.ruc}}** ("el Responsable"). Se aplica a los datos personales de terceros que el Responsable ingresa al Servicio y que el Encargado trata por su cuenta.

## 1. Definiciones

Los términos "Responsable del Tratamiento", "Encargado del Tratamiento", "datos personales", "titular" y "tratamiento" tienen el significado previsto en la Ley Orgánica de Protección de Datos Personales de la República del Ecuador ("LOPDP"). Los demás términos con mayúscula tienen el significado de los Términos de Servicio.

## 2. Objeto

El Encargado trata, por instrucción documentada del Responsable, los datos personales de terceros que el Responsable ingresa al Servicio, con la finalidad de:

- generar, firmar electrónicamente, transmitir al Servicio de Rentas Internas ("SRI") y conservar sus comprobantes electrónicos;
- enviar, por su instrucción, la copia de esos comprobantes y sus órdenes de compra a los destinatarios que el Responsable indica;
- almacenar y procesar los catálogos y datos de operación con los que el Responsable gestiona su negocio en el Servicio.

## 3. Categorías de datos y de titulares

- **Titulares:** los compradores y clientes del Responsable; los destinatarios y transportistas de sus guías de remisión, con la placa del vehículo; sus proveedores, incluidas las personas naturales; y las demás personas que el Responsable incluya en sus comprobantes, catálogos u operaciones.
- **Categorías de datos:** identificación (RUC, cédula o pasaporte), nombre o razón social, dirección, correo electrónico y teléfono; los datos de las operaciones en que intervienen (ítems, importes, impuestos, formas de pago, cobros, datos del traslado); y los demás datos exigidos por el esquema de comprobantes electrónicos del SRI según el tipo de documento.

Estas categorías incluyen, cuando el Responsable los utiliza, los "Campos Adicionales" (a nivel de comprobante) y los "Detalles Adicionales" (a nivel de cada ítem) que el esquema del SRI prevé como texto libre. Su contenido lo decide el Responsable, que se obliga a no incluir en ellos datos sensibles.

**Catálogos y datos de operación.** Cuando el Responsable guarda a sus clientes o proveedores en los catálogos del Servicio, registra órdenes o cobros, o carga un lote de facturación masiva, el Encargado almacena esos datos de forma independiente del comprobante, con las mismas categorías indicadas arriba.

El catálogo de productos o servicios y el inventario son información propia del negocio del Responsable, no datos personales de un titular, y su tratamiento se rige por los Términos de Servicio y la Política de Privacidad.

El Encargado no trata otras categorías de datos de los titulares, ni los utiliza para fines distintos de los instruidos por el Responsable.

## 4. Instrucciones

El Responsable instruye al Encargado mediante el uso normal del Servicio: lo que hacen sus usuarios en la aplicación, lo que hacen las aplicaciones a las que entrega una clave de la API y los asistentes de inteligencia artificial que sus usuarios autorizan. El envío de datos a las direcciones de notificación (webhooks) que el Responsable configura, y a las aplicaciones y asistentes que conecta, es una instrucción suya: esos destinatarios los elige el Responsable y no son subencargados del Encargado.

## 5. Obligaciones del Encargado

El Encargado se compromete a:

1. tratar los datos únicamente conforme a las instrucciones documentadas del Responsable, y avisarle si considera que una instrucción infringe la LOPDP;
2. garantizar la confidencialidad del personal con acceso a los datos, y limitar ese acceso a lo necesario para soporte, verificación de pagos y resolución de incidencias;
3. implementar medidas técnicas y organizativas apropiadas para proteger los datos, descritas de manera general, a título informativo, en la sección 5 de la Política de Privacidad;
4. notificar al Responsable, sin demora indebida y a más tardar dentro de las setenta y dos (72) horas desde que tenga conocimiento, cualquier vulneración de seguridad que afecte los datos que trata por su cuenta, con la información disponible sobre su naturaleza, los datos y titulares afectados y las medidas adoptadas;
5. realizar transferencias internacionales únicamente cuando sean necesarias para prestar el Servicio, mediante los subencargados de la sección 7;
6. asistir al Responsable, en la medida de lo razonable, para atender las solicitudes de los titulares respecto de sus derechos bajo la LOPDP;
7. suprimir o devolver los datos al Responsable cuando este lo solicite y sea técnica y legalmente posible, conforme a la sección 8.

## 6. Declaración del Responsable

El Responsable declara que cuenta con base legal para el tratamiento de los datos personales que ingresa al Servicio y que ha cumplido las obligaciones que le corresponden conforme a la legislación aplicable, incluida la de informar a los titulares. Es el único responsable de la exactitud, licitud y actualidad de esos datos.

## 7. Subencargados

El Responsable autoriza el uso de los siguientes subencargados, en operación al momento de la aceptación de este DPA:

| Subencargado | Finalidad | Dónde |
|---|---|---|
| DigitalOcean | Servidores del Servicio, base de datos y sus respaldos | Estados Unidos |
| Cloudflare | Resolución de nombres, proxy inverso, red de entrega de contenido y protección contra ataques; el contenido de las solicitudes puede tratarse de forma transitoria durante el tránsito | Red global |
| Mailgun | Envío de correos, incluida la copia de comprobantes a compradores y las órdenes de compra a proveedores | Estados Unidos |
| Sentry | Monitoreo y diagnóstico de errores | Estados Unidos |
| Better Stack | Registros técnicos para monitoreo operativo y diagnóstico | Estados Unidos |

El SRI recibe los comprobantes como autoridad tributaria, por mandato legal y como responsable independiente; no es subencargado del Encargado.

El Responsable autoriza las transferencias internacionales de datos necesarias para prestar el Servicio mediante estos subencargados, que el Encargado selecciona y mantiene por aplicar medidas de seguridad apropiadas.

El Encargado notificará al Responsable con al menos treinta (30) días de antelación antes de incorporar un nuevo subencargado, indicando si implica una nueva transferencia internacional. El Responsable puede oponerse dentro de ese plazo por motivos razonables relativos a la protección de datos; si las partes no llegan a un acuerdo, el Responsable puede terminar el Servicio sin penalidad.

## 8. Retención, supresión y devolución

El Servicio almacena los datos de los titulares en los comprobantes electrónicos, con los metadatos de su firma, transmisión y autorización, y en los catálogos y datos de operación descritos en la sección 3. Fuera de ellos, el Servicio no almacena datos de los titulares del Responsable, salvo el registro de los correos que el Servicio envía por cuenta del Responsable, cuyo contenido se conserva noventa (90) días y su destinatario, asunto, adjuntos y resultado dos (2) años, y los registros de entrega de Mailgun, que se conservan según su política.

**Comprobantes autorizados.** Los datos contenidos en comprobantes electrónicos están sujetos al período de conservación obligatorio de la normativa tributaria ecuatoriana, en particular el Código Tributario y el Reglamento de Comprobantes de Venta, Retención y Documentos Complementarios. **Durante ese período (siete (7) años, el mayor de los previstos en el Art. 55 del Código Tributario), el Encargado no eliminará estos datos, incluso ante una solicitud del Responsable**, en aplicación de la limitación del derecho de supresión por obligación legal prevista en la LOPDP.

**Catálogos y datos de operación.** Una entrada de los catálogos no es por sí misma un documento tributario. El Responsable puede corregirla o desactivarla desde el Servicio en cualquier momento. Cuando el Responsable pide la supresión de los datos personales de una entrada que no figura en un comprobante autorizado, el Encargado los anonimiza: la entrada queda sin nombre, identificación ni datos de contacto, y las operaciones que la usan conservan su historia.

**Copia de pruebas.** El Responsable puede vaciar su copia de pruebas desde el Servicio; sus datos se eliminan de forma definitiva.

**Devolución.** El Responsable puede exportar en cualquier momento, desde el Servicio, sus catálogos, reportes y comprobantes (XML y RIDE).

**Al terminar la relación.** El Encargado atenderá las solicitudes de supresión de los datos que no formen parte de comprobantes autorizados ni deban conservarse por otra obligación legal. Lo eliminado permanece en los respaldos de la base de datos hasta que estos caducan, a los siete (7) días.

## 9. Auditoría

El Encargado pondrá a disposición del Responsable información razonable que demuestre el cumplimiento de este DPA, sin que ello implique acceso directo a la infraestructura, al código fuente ni a información de otros clientes del Encargado.

## 10. Responsabilidad

La responsabilidad de las partes bajo este DPA se rige por lo dispuesto en los Términos de Servicio.

## 11. Vigencia y aceptación

Este DPA forma parte de la relación entre el Responsable y Comprobify y requiere aceptación expresa, junto con los Términos de Servicio y la Política de Privacidad, según la sección 1 de los Términos. Permanece vigente mientras el Responsable mantenga una cuenta en el Servicio y termina con su baja, sin perjuicio de las obligaciones de confidencialidad y de las de la sección 8, que sobreviven a la terminación.
