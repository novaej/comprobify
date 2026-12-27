# Política de Privacidad — Comprobify

Esta Política de Privacidad describe cómo **{{operador.nombre}}**, persona natural con RUC **{{operador.ruc}}**, titular de la plataforma Comprobify ("Comprobify", "nosotros"), trata los datos personales en la prestación de su servicio de facturación electrónica y gestión empresarial (ERP) (el "Servicio"), en cumplimiento de la Ley Orgánica de Protección de Datos Personales de la República del Ecuador (la "LOPDP") y su Reglamento.

El Servicio comprende la aplicación web, los procesos que la acompañan (envío de comprobantes al SRI, correos, tareas programadas) y, cuando estén disponibles, sus integraciones: la interfaz de programación (API), las notificaciones a sistemas del Cliente (webhooks) y la conexión con asistentes de inteligencia artificial. El sitio público y el sitio de documentación de Comprobify no requieren cuenta y no recogen datos personales más allá de los técnicos descritos en la sección 6.

## 1. Roles: quién es responsable de qué

Es importante distinguir dos roles, porque determinan quién decide qué se hace con los datos:

- **El Cliente (la persona natural o jurídica que usa Comprobify) es el Responsable del Tratamiento** de los datos personales de terceros que ingresa al Servicio para operar su negocio: sus compradores, los destinatarios y transportistas de sus guías de remisión, sus proveedores y las demás personas que figuren en sus comprobantes, catálogos y operaciones. Es el Cliente quien decide qué datos se incluyen y con qué finalidad.
- **Comprobify actúa como Encargado del Tratamiento** respecto de esos datos: los procesa únicamente para prestar el Servicio por instrucción del Cliente, y no los utiliza para ningún fin propio (marketing, perfilamiento, venta a terceros u otros), salvo cuando sea estrictamente necesario para la seguridad del Servicio, la prevención de fraude, el cumplimiento de obligaciones legales o la resolución de incidencias. Este tratamiento se rige además por el Acuerdo de Procesamiento de Datos ("DPA").

**Comprobify es el Responsable del Tratamiento** de los datos de las cuentas de usuario (de quien registra la empresa y de cada usuario que el Cliente invita), de sus sesiones y de la seguridad del acceso, de la relación comercial con el Cliente (suscripción, pagos y las facturas que Comprobify le emite) y de la evidencia de aceptación de estos documentos.

## 2. Qué datos tratamos

| Dato | De quién | Por qué |
|---|---|---|
| Nombre, correo electrónico, contraseña (almacenada solo como hash, nunca en texto plano), idioma preferido y, si el usuario la activa, la configuración de verificación en dos pasos (cifrada) | De cada usuario | Crear y proteger la cuenta, identificar al usuario y enviarle las comunicaciones del Servicio |
| Dirección IP, navegador y dispositivo (user-agent), fechas de inicio y de última actividad de cada sesión, y los dispositivos que el usuario decide recordar | De cada usuario | Mantener la sesión, cerrarla por inactividad y proteger la cuenta (secciones 5 y 6) |
| Rol de cada usuario en la empresa, los puntos de emisión a los que se limita y las invitaciones enviadas (correo del invitado) | Del Cliente | Gestionar quién accede a qué dentro de la cuenta del Cliente |
| RUC, razón social, nombre comercial, direcciones de la matriz y de los establecimientos, datos tributarios, logotipo opcional y configuración de la empresa | Del Cliente | Identificar a la empresa, emitir sus comprobantes y su representación impresa (RIDE) |
| Certificado de firma electrónica (.p12), con su clave privada cifrada, y los datos del certificado (titular, emisor, vigencia) | Del Cliente | Firmar electrónicamente (XAdES-BES) los comprobantes que el Cliente emite, como exige el SRI |
| Datos de los comprobantes electrónicos: identificación (RUC, cédula o pasaporte), nombre o razón social, dirección, correo electrónico y teléfono del comprador, y los datos de destinatarios, transportistas (incluida la placa del vehículo, que puede identificar a una persona) y proveedores que el tipo de comprobante exija, además de los campos de texto libre que el Cliente utilice | Del Cliente, por instrucción suya | Generar, firmar, transmitir y conservar comprobantes válidos ante el SRI |
| Catálogos de clientes y proveedores, catálogo de productos o servicios, inventario, órdenes de compra y de venta, cobros recibidos, cargas de facturación masiva y demás datos de operación | Del Cliente | Prestar las funciones de gestión empresarial del Servicio por instrucción del Cliente |
| Correos que el Servicio envía para el Cliente (los avisos a sus usuarios, las invitaciones, la copia del comprobante para el comprador, la orden de compra para el proveedor): destinatario, asunto, contenido, nombres de los adjuntos y resultado del envío y de la entrega. Los enlaces de un solo uso se guardan ocultos. Los consultan el propietario y los administradores de la empresa | Del Cliente | Entregar a sus usuarios y a terceros lo que el Cliente decide enviarles, y permitirle comprobar qué se envió y si llegó |
| Comprobantes de pago por transferencia (archivos e identificador bancario) o, si el pago es con tarjeta, el importe, el estado, el código de autorización, la marca y los últimos dígitos de la tarjeta y el identificador de la transacción | Del Cliente, o del procesador de pagos | Verificar el pago de la suscripción, conciliarlo y atender reclamos o reversos |
| RUC, razón social, dirección y correo electrónico del Cliente para la facturación de su suscripción | Del Cliente | Emitir a nombre del Cliente la factura electrónica de su suscripción, como exige la normativa tributaria |
| Registro de actividad: qué usuario realizó cada acción relevante sobre la cuenta, la empresa y sus operaciones, y cuándo | Del Cliente y de cada usuario | Trazabilidad, seguridad y atención de incidencias (sección 6) |
| Notificaciones en la aplicación y preferencias de notificación de cada usuario | De cada usuario | Avisar de lo que requiere atención por el canal que el usuario elige |
| Dirección IP, user-agent, fecha, usuario y copia exacta de cada documento legal aceptado | Del usuario que acepta en nombre del Cliente | Evidencia de la aceptación de los Términos de Servicio, esta Política y el DPA |
| Cuando estén disponibles: claves de la API (almacenadas solo como hash), autorizaciones otorgadas a asistentes de inteligencia artificial, direcciones de notificación (webhooks) configuradas, el registro de sus entregas y el registro de uso de la API | Del Cliente | Prestar las integraciones del Servicio y protegerlas (secciones 4 a 6) |

**Datos de tarjeta.** Cuando el Cliente paga con tarjeta, Comprobify **no recibe, no transmite y no almacena en ningún momento el número completo de la tarjeta ni su código de seguridad**. Esos datos se ingresan directamente en el formulario del procesador de pagos. De la respuesta del procesador, Comprobify conserva solo los datos indicados en la tabla; los datos de identificación del titular de la tarjeta que el procesador devuelva (correo, teléfono, documento) se descartan sin almacenarse.

**Campos de texto libre.** El esquema del SRI prevé "Campos Adicionales" (a nivel de comprobante) y "Detalles Adicionales" (a nivel de cada ítem) como texto libre. Su contenido lo decide el Cliente y puede incluir información distinta de la exigida por la normativa del SRI. El Cliente no debe incluir en ellos datos sensibles.

**Copia de pruebas.** Cada empresa cuenta con una copia de pruebas para ensayar el Servicio en el ambiente de pruebas del SRI. Los datos que el Cliente ingresa en ella reciben el mismo tratamiento y protección que los de la empresa real. Al activar la empresa en producción, y si el Cliente lo elige, el Servicio copia a la empresa real los catálogos y plantillas de la copia de pruebas.

## 3. Base legal y finalidad

- **Ejecución del contrato:** los Términos de Servicio, aceptados electrónicamente por el Cliente, son el contrato entre el Cliente y el Operador. Los datos de las cuentas de usuario, de la empresa, del certificado y de la suscripción se tratan para cumplirlo, es decir, para prestar el Servicio.
- **Cumplimiento de obligaciones legales:** la emisión de las facturas de Comprobify al Cliente y la conservación de comprobantes y registros durante los plazos de la normativa tributaria.
- **Interés legítimo:** la seguridad del Servicio, la prevención de fraude y abuso, y el diagnóstico de errores, con los datos mínimos descritos en las secciones 5 y 6.
- **Instrucción del Responsable:** los datos de terceros que el Cliente ingresa se tratan por su instrucción, con la finalidad de prestarle el Servicio, conforme al DPA.
- **Consentimiento:** solo para lo que se pida expresamente en el momento correspondiente; hoy, ningún tratamiento del Servicio depende de él.

Comprobify envía a los usuarios las comunicaciones necesarias para el Servicio: verificación de la cuenta, restablecimiento de contraseña, invitaciones, avisos de facturación y de seguridad y cambios en estos documentos. Las demás notificaciones se configuran en las preferencias de cada usuario. Comprobify no envía publicidad sin consentimiento previo.

## 4. Con quién compartimos datos

**Subencargados del tratamiento.** Estos proveedores tratan datos personales por cuenta de Comprobify, conforme a sus instrucciones y a sus propios compromisos de confidencialidad y seguridad:

| Proveedor | Para qué | Dónde |
|---|---|---|
| DigitalOcean | Servidores del Servicio, base de datos PostgreSQL y sus respaldos | Estados Unidos |
| Cloudflare | Resolución de nombres (DNS), proxy inverso, red de entrega de contenido y protección contra ataques; aloja además el sitio de documentación. El tráfico hacia el Servicio atraviesa su red, por lo que su contenido puede tratarse de forma transitoria durante el tránsito | Red global |
| Mailgun | Envío de los correos del Servicio y de los que el Cliente envía a sus compradores y proveedores | Estados Unidos |
| Sentry | Monitoreo de errores, configurado para no recibir encabezados, cuerpos de las solicitudes ni direcciones IP (sección 6) | Estados Unidos |
| Better Stack | Registros técnicos del Servicio (sección 6) y monitoreo de su disponibilidad | Estados Unidos |

**Terceros que actúan como responsables independientes.** Estos destinatarios no tratan datos por cuenta de Comprobify: determinan sus propios fines y medios en cumplimiento de sus obligaciones legales.

- **SRI (Servicio de Rentas Internas):** autoridad tributaria, receptora obligatoria de los comprobantes electrónicos por mandato legal.
- **Payphone:** procesa los pagos con tarjeta de la suscripción del Cliente, cuando el Cliente elige ese medio. Comprobify recibe de Payphone solo el resultado de la transacción y los datos indicados en la sección 2.
- **Autoridades competentes:** cuando una ley o una orden de autoridad competente lo exija.

**Destinatarios que el Cliente elige.** Cuando el Cliente lo decide, el Servicio entrega datos a quienes él indica: el correo de un comprador o de un proveedor y, cuando estén disponibles las integraciones, la dirección de notificación (webhook) que configure, las aplicaciones a las que entregue una clave de la API y los asistentes de inteligencia artificial que autorice. Esas entregas son instrucciones del Cliente. El proveedor de una aplicación o de un asistente que el Cliente elige no es subencargado de Comprobify: trata los datos conforme a sus propios términos y a la relación que tenga con el Cliente.

**Transferencias internacionales.** Los datos del Servicio se alojan y tratan fuera del Ecuador, principalmente en Estados Unidos, como se indica arriba. Esas transferencias se realizan solo para prestar el Servicio, con proveedores que mantienen medidas de seguridad apropiadas.

No vendemos ni compartimos datos personales con terceros para fines comerciales o publicitarios. Comprobify avisará de los cambios en esta lista de proveedores conforme a la sección 12 y al DPA.

## 5. Medidas de seguridad

- **Aislamiento de los datos de cada empresa en la base de datos** mediante Row-Level Security (RLS) de PostgreSQL: las tablas con datos de cada empresa están protegidas en el propio motor de base de datos, no solo por la lógica de la aplicación. La protección es de falla cerrada: una consulta que no declara a qué empresa pertenece es rechazada con un error y no devuelve datos.
- **Cuentas de base de datos con privilegios mínimos:** la aplicación no usa una cuenta de superusuario, no puede eludir las políticas de RLS ni borrar registros, y las tareas que necesitan ver varias empresas usan una cuenta separada que deja constancia de su motivo.
- **Cifrado de la clave privada de firma** con AES-256-GCM. La clave de cifrado se guarda fuera de la base de datos y puede rotarse.
- **Cifrado en tránsito y en reposo:** TLS en todas las comunicaciones con el Servicio, y la base de datos y sus respaldos cifrados en reposo por el proveedor.
- **Contraseñas almacenadas solo como hash**, y **verificación en dos pasos** (código de una aplicación de autenticación) opcional para cada usuario, que la empresa puede exigir a todos sus miembros. Un usuario puede pedir que un dispositivo se recuerde por treinta (30) días; cerrar todas las sesiones, restablecer la contraseña o desactivar la verificación lo olvida.
- **Cierre de sesión por inactividad**, con el plazo que fija cada empresa (de 5 minutos a 8 horas).
- **Acceso de Comprobify a los datos del Cliente** limitado a lo necesario para soporte, verificación de pagos y resolución de incidencias, protegido con verificación en dos pasos y registrado.
- **Enlaces de un solo uso que caducan** para verificar el correo, restablecer la contraseña y aceptar invitaciones. Abrir un enlace no lo consume; solo confirmar la acción.
- **Diseño anti-enumeración** en el registro y el restablecimiento de contraseña: un correo registrado y uno no registrado reciben la misma respuesta.
- **Limitación de intentos** por correo electrónico y por dirección IP en el inicio de sesión, el registro, el restablecimiento de contraseña, la verificación y las invitaciones, y bloqueo temporal tras códigos de verificación incorrectos.
- **Registros técnicos con una lista cerrada de campos**, que nunca incluyen contraseñas, claves, encabezados, cuerpos de solicitudes ni datos de certificados (sección 6).
- **Respaldos diarios** de la base de datos, con recuperación a cualquier momento de los últimos siete (7) días, y un simulacro de restauración periódico.
- **Integraciones, cuando estén disponibles:** las claves de la API se guardan solo como hash y pueden revocarse; las notificaciones a sistemas del Cliente van firmadas; un asistente de inteligencia artificial no realiza un cambio en un solo paso: primero recibe una vista previa de lo que haría, y solo lo realiza con un segundo pedido, que debe hacer después de que el usuario lo apruebe en la conversación con el asistente. Esa aprobación ocurre en el asistente, no en el Servicio.

## 6. Registros

**Registro de actividad.** Comprobify guarda, en la base de datos de cada empresa, quién realizó cada acción relevante y cuándo: los cambios de la cuenta, de los usuarios y de la suscripción, y las operaciones de comprobantes, inventario, compras y ventas. Cuando la acción cambia un dato personal (el correo de un cliente, la dirección de un proveedor), el registro indica que cambió, no su nuevo valor. Lo consultan los usuarios de la empresa con permiso para ello. Las acciones sobre la cuenta, los usuarios, la configuración y la suscripción se conservan dos (2) años; las operaciones, que respaldan los comprobantes, el plazo tributario.

**Registros técnicos.** Para la seguridad y el diagnóstico del Servicio, sus procesos escriben registros técnicos, enviados a Better Stack. Cada línea indica qué ocurrió (por ejemplo, un envío al SRI y su resultado) con identificadores internos: de la empresa, del usuario, de la tarea y la clave de acceso del comprobante cuando corresponde. **No incluyen direcciones IP, contraseñas, claves, encabezados ni el contenido de las solicitudes o de los comprobantes.** Se conservan un máximo de treinta (30) días. Cuando esté disponible la API, cada solicitud a ella se registra con el identificador de la clave usada, la ruta, el resultado y su duración, nunca con la clave ni con el contenido.

**Errores.** Los errores del Servicio se envían a Sentry con la ruta de la página (sin parámetros), sin encabezados, cuerpos de solicitudes ni direcciones IP, y se conservan según la política de ese proveedor, con un máximo de noventa (90) días.

**Direcciones IP.** El Servicio guarda la dirección IP de un usuario solo en tres lugares:
- en cada sesión, mientras está vigente (hasta siete días) y un día más;
- en la evidencia de aceptación de los documentos legales, que se conserva con ella;
- como huella criptográfica (hash), nunca en claro, en los contadores que limitan los intentos de acceso, que se eliminan al cabo de un día.

Cloudflare trata la dirección IP de cada solicitud de forma transitoria para entregarla y proteger el Servicio.

## 7. Cookies y almacenamiento en el navegador

El Servicio usa solo lo necesario para funcionar:

- una cookie de sesión, que mantiene al usuario autenticado;
- una cookie de dispositivo recordado, solo si el usuario la pide al verificar su código, por treinta (30) días;
- una cookie con el idioma elegido, y el tema visual (claro u oscuro) guardado en el navegador.

Comprobify no usa cookies publicitarias ni herramientas de analítica o de seguimiento de terceros. El formulario de pago de Payphone, que se carga cuando el Cliente paga con tarjeta, puede usar las suyas conforme a su propia política.

## 8. Retención de datos

| Datos | Se conservan |
|---|---|
| Comprobantes electrónicos, su XML firmado y autorizado, su número y fecha de autorización, su historial y un resumen de cada intercambio con el SRI | Siete (7) años, el plazo tributario (ver abajo) |
| Copia íntegra de cada respuesta del SRI | Noventa (90) días. Es un duplicado técnico, usado solo para soporte; el resumen se conserva |
| Registro de actividad: la cuenta, los usuarios, la configuración, el certificado, la suscripción y los pagos, incluidos los inicios de sesión | Dos (2) años |
| Registro de actividad: comprobantes, inventario, compras, ventas, cobros y catálogos | Siete (7) años, el plazo tributario |
| Historial de pagos, sus comprobantes y las facturas emitidas al Cliente | Los plazos de la normativa tributaria y contable |
| Catálogos de clientes, proveedores y productos, y demás datos de operación | Mientras la cuenta esté activa (ver abajo) |
| Cuentas de usuario | Mientras la cuenta esté activa, y hasta que se atienda una solicitud de supresión (sección 9) |
| Sesiones y contadores de intentos | Ver sección 6 |
| Notificaciones en la aplicación | Ciento ochenta (180) días |
| Registros técnicos y de errores | Ver sección 6 |
| Cuando estén disponibles: el número diario de solicitudes de cada clave de la API | Dos (2) años |
| Cuando estén disponibles: la respuesta guardada para repetir una solicitud a la API sin duplicarla | Veinticuatro (24) horas |
| Cuando estén disponibles: el registro de entregas de las notificaciones (webhooks) | Treinta (30) días |
| Cuando estén disponibles: la autorización otorgada a un asistente de inteligencia artificial | Hasta que el usuario o el Cliente la revoquen |
| Cuando estén disponibles: las vistas previas de operaciones preparadas por un asistente, con sus datos y su resultado | Treinta (30) días |
| Correos enviados para el Cliente: su contenido | Noventa (90) días |
| Correos enviados para el Cliente: destinatario, asunto, adjuntos y resultado | Dos (2) años |
| Registros de entrega del proveedor de correo | Según la política de Mailgun |
| Respaldos de la base de datos | Siete (7) días |

**Comprobantes y plazo tributario.** Los comprobantes electrónicos y su historial de autorización, firma y transmisión están sujetos a los plazos de conservación de la normativa tributaria ecuatoriana, en particular el Código Tributario y el Reglamento de Comprobantes de Venta, Retención y Documentos Complementarios. El Art. 55 del Código Tributario fija la prescripción en cinco (5) años en los casos ordinarios y en siete (7) cuando la declaración no fue presentada o lo fue de forma incompleta; Comprobify aplica el plazo mayor. **Durante ese plazo, Comprobify no eliminará ni permitirá eliminar esos datos, incluso ante una solicitud de supresión**: el derecho de supresión no aplica cuando la conservación es necesaria para cumplir una obligación legal (LOPDP). Por la misma razón, un comprobante no se borra: el Servicio permite registrar su anulación ante el SRI, y el comprobante se conserva con esa marca.

**Catálogos y datos de operación.** Una entrada de los catálogos no es por sí misma un documento tributario. El Cliente puede corregirla o desactivarla desde el Servicio en cualquier momento; una entrada desactivada deja de ofrecerse, pero se conserva. Para suprimir los datos personales de una entrada que no figure en un comprobante autorizado, el Cliente escribe a `{{soporte.email}}`, y Comprobify los anonimiza: la entrada queda sin nombre, identificación ni datos de contacto, y lo que la usa conserva su historia.

**Copia de pruebas.** El Cliente puede vaciar su copia de pruebas en cualquier momento desde el Servicio. Sus datos se eliminan de forma definitiva y la copia vuelve a recibir los catálogos de la empresa real.

**Logotipo.** El Cliente puede eliminar el logotipo de su empresa en cualquier momento. La representación impresa (RIDE) de todos sus comprobantes, incluidos los ya autorizados, se genera entonces sin él; el XML autorizado por el SRI no cambia.

**Al terminar la relación.** Terminada la relación con el Cliente, Comprobify atenderá las solicitudes de supresión de los datos de la cuenta, de los usuarios y de operación que no formen parte de un comprobante autorizado ni deban conservarse por otra obligación legal. Lo eliminado de la base de datos permanece en los respaldos hasta que estos caducan, a los siete (7) días.

## 9. Derechos de los titulares

La LOPDP reconoce a los titulares los derechos de acceso, rectificación y actualización, eliminación, oposición, portabilidad, suspensión del tratamiento y a no ser objeto de decisiones basadas únicamente en tratamientos automatizados.

- **Los compradores, proveedores y demás terceros** cuyos datos constan en los comprobantes u operaciones del Cliente ejercen sus derechos **ante el Cliente**, Responsable del Tratamiento. Comprobify, como Encargado, colaborará con el Cliente para atenderlos en la medida técnicamente posible. La eliminación no aplica a los datos de comprobantes autorizados durante el plazo de conservación obligatorio (sección 8).
- **Cada usuario** puede consultar y corregir su nombre, cambiar su contraseña, gestionar su verificación en dos pasos y cerrar sus sesiones desde su cuenta, y fijar sus preferencias de notificación.
- **El Cliente** puede exportar desde el Servicio sus catálogos, reportes y comprobantes (XML y RIDE), lo que le permite llevar sus datos a otro servicio.
- **Cualquier otra solicitud** sobre los datos de los que Comprobify es Responsable (sección 1) se dirige a `{{soporte.email}}`. Comprobify responderá dentro de los plazos de la LOPDP. Si el titular no queda conforme, puede acudir a la Superintendencia de Protección de Datos Personales.

## 10. Decisiones automatizadas

El Servicio no toma decisiones basadas únicamente en tratamientos automatizados que produzcan efectos jurídicos sobre las personas, ni elabora perfiles. Las reglas automáticas de la suscripción (por ejemplo, el paso al plan gratuito por falta de pago) aplican los Términos de Servicio y se avisan con anticipación.

## 11. Vulneraciones de seguridad

Si ocurre una vulneración de seguridad que afecte datos personales, Comprobify cumplirá las obligaciones de notificación que establece la LOPDP ante la Superintendencia de Protección de Datos Personales y los titulares afectados, y notificará al Cliente conforme al DPA cuando afecte datos que trata por su cuenta.

## 12. Cambios a esta política

Publicaremos cualquier cambio en esta política como una nueva versión. Cuando un cambio sea sustancial, Comprobify lo avisará y pedirá una nueva aceptación antes de que el Cliente continúe usando el Servicio.

## 13. Contacto

`{{operador.nombre}}` — RUC `{{operador.ruc}}` — {{operador.domicilio}} — `{{soporte.email}}`
