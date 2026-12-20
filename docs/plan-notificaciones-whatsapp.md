# Notificaciones por WhatsApp: viabilidad, costos, reglas y requisitos

> Estado: **análisis previo a la decisión del cliente**. Todavía no hay número ni cuenta de Meta.
> La implementación sería un **alcance aparte**, que se cotiza solo si el cliente la aprueba.
> Fecha del análisis: 19 de diciembre de 2026.

---

## 1. Resumen ejecutivo

| Pregunta | Respuesta corta |
|---|---|
| ¿Es factible? | **Sí**, por la vía oficial: WhatsApp Cloud API de Meta. El sistema ya está preparado para agregar otro canal. |
| ¿Cuánto cuesta? | Unos **S/ 0.10 por mensaje** entregado. El total depende de cuántos avisos se envíen y a cuántas personas: entre **S/ 30 y S/ 270 al mes** en escenarios normales. No hay mensualidad de la API. |
| ¿Qué riesgos tiene? | La verificación del negocio puede demorar, Meta puede rechazar las plantillas, el costo es variable y las tarifas cambian cada trimestre. |
| ¿Qué se necesita? | Una cuenta de Meta Business verificada con el RUC, un número de teléfono dedicado, una tarjeta registrada en Meta y la lista de destinatarios. |

---

## 2. Situación actual (Telegram)

Hoy los avisos llegan a un **grupo de Telegram con temas**. El servicio es gratuito y no tiene límite de mensajes.

| Aviso | Cuándo se envía | Dónde está en el código |
|---|---|---|
| 🚨 Alertas: stock bajo y vencimientos | Después de una venta, recepción, traslado o conteo | `notifyStockChangesLater` en `src/infrastructure/notifications/index.ts` |
| 📦 Recepciones | Al registrar una recepción | `sendNoticeLater` en `src/infrastructure/notifications/index.ts` |
| 🔁 Traslados | Al despachar o recibir un traslado | `sendNoticeLater` en `src/infrastructure/notifications/index.ts` |
| ☀️ Resumen diario | Una vez al día, por cron | `src/app/api/cron/daily-alerts/route.ts` |

El envío está detrás de una interfaz de canal (`NotificationChannel` en `src/domain/repositories/notification-repository.ts`). Telegram es solo una implementación (`src/infrastructure/notifications/telegram.ts`).

---

## 3. Viabilidad: **alta**

- **Técnicamente:** WhatsApp se agrega como un canal nuevo que cumple la misma interfaz. Las ventas, el inventario y los traslados no se tocan.
- **Convivencia:** Telegram puede seguir activo como respaldo gratuito, por ejemplo con los avisos de rutina por Telegram y los urgentes por WhatsApp.
- **Condición importante:** WhatsApp no deja enviar texto libre en cualquier momento, como Telegram. Los avisos deben convertirse en **plantillas aprobadas por Meta** (ver sección 5).

---

## 4. Opciones para conectarse a WhatsApp

| Opción | Ventajas | Desventajas | Veredicto |
|---|---|---|---|
| **A. WhatsApp Cloud API (Meta, directa)** | Es oficial, no tiene mensualidad, solo se paga el precio de Meta por mensaje y tiene documentación pública. | Hay que hacer uno mismo la verificación del negocio y la configuración. | ✅ **Recomendada** |
| **B. Intermediario (BSP): Twilio, Gupshup, etc.** | Tiene panel propio, soporte y una alta más guiada. | Cobra un margen por mensaje o una mensualidad, además del precio de Meta. | Alternativa si se quiere soporte |
| **C. Librerías no oficiales (whatsapp-web.js, Baileys, etc.)** | Son "gratis". | **Violan los términos de WhatsApp**: el número puede ser **bloqueado permanentemente** sin aviso, y son inestables. | ❌ Descartada |

---

## 5. Reglas de WhatsApp que hay que respetar

1. **Ventana de 24 horas**
   - Solo se puede enviar texto libre si la persona escribió al número en las últimas 24 horas.
   - Fuera de esa ventana, que en avisos automáticos es casi siempre, solo se pueden enviar **plantillas aprobadas por Meta**.
2. **Plantillas (templates)**
   - Cada tipo de aviso es una plantilla con un texto fijo y espacios variables, que Meta revisa antes de permitir su uso.
   - Ejemplo: `⚠️ Stock bajo: {{1}}, quedan {{2}} unidades en {{3}}.`
3. **Categorías de plantilla:** *marketing*, *utility* (transaccional) y *authentication*.
   - Los avisos del POS deben ser **utility**.
   - Si el texto parece publicitario, Meta puede reclasificar la plantilla como *marketing*, que es más cara.
4. **No hay grupos con temas como en Telegram.** Cada destinatario recibe su propio mensaje, y **cada uno se cobra por separado**.
5. **No hay mensajes silenciosos.** Todos los avisos suenan, a menos que cada persona silencie el chat.
6. **Límites de longitud** en los textos variables. El resumen diario largo debe acortarse o incluir un enlace al panel.
7. **Consentimiento (opt-in).** Cada destinatario debe aceptar recibir los mensajes y poder darse de baja.
8. **Calidad del número.** Si los destinatarios bloquean o reportan el número, Meta baja su "calidad" y limita los envíos.
9. **Datos personales (Ley N.° 29733).** Se guardarán los teléfonos de los empleados: hay que tener su consentimiento y usarlos solo para este fin.

---

## 6. Costos

### 6.1 Cómo cobra Meta
- Desde julio de 2025, Meta **cobra por cada mensaje entregado**, no por conversación.
- Desde abril de 2026, Perú se factura **en soles (PEN)**.
- La categoría *utility* cuesta **≈ S/ 0.10 por mensaje**.
  - Es una referencia de terceros, con tarifa vigente desde el 1 de octubre de 2026.
  - Ese mes Meta **subió** la tarifa *utility* en Perú.
  - ⚠️ **Hay que confirmarla en la tabla oficial de Meta antes de cotizar al cliente.**
- **Descuentos por volumen:** de −5 % a −15 % en *utility*, según el volumen mensual. A este volumen probablemente no aplican.
- **Mensajes de servicio** (respuestas dentro de la ventana de 24 h): 1 000 gratis al mes por número. Desde octubre de 2026 se cobra el exceso. Para avisos automáticos casi no aplica.
- **Calendario:** Meta solo cambia tarifas el primer día de cada trimestre, con al menos un mes de aviso.

### 6.2 Escenarios mensuales (a S/ 0.10 por mensaje)

| Avisos al día | Destinatarios | Mensajes al mes | Costo aprox. al mes |
|---|---|---|---|
| 10 | 1 | ~300 | **~S/ 30** |
| 30 | 1 | ~900 | **~S/ 90** |
| 30 | 3 | ~2 700 | **~S/ 270** |

> Fórmula: `avisos al día × destinatarios × 30 días × S/ 0.10`

### 6.3 Otros costos
| Concepto | Costo |
|---|---|
| Suscripción a la API de Meta | S/ 0, no existe |
| Número dedicado (chip prepago) | ~S/ 5–10, una vez, más recargas mínimas para mantenerlo activo |
| Intermediario (solo con la opción B) | Margen por mensaje o mensualidad, según el proveedor |
| Desarrollo e integración (alcance aparte) | Estimado de **3 a 5 días** de trabajo |

### 6.4 Cómo mantener el costo bajo
- **Agrupar avisos.** En lugar de un mensaje por cada producto con stock bajo, enviar uno con la lista.
- **Solo lo urgente por WhatsApp.** Dejar recepciones, traslados y el resumen en Telegram, que es gratis.
- **Tope diario de mensajes**, configurable desde el panel, para evitar sorpresas en la factura.
- **Pocos destinatarios.** Elegir solo a quienes realmente deben actuar ante cada aviso.

---

## 7. Riesgos y cómo mitigarlos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Meta demora o rechaza la verificación del negocio | No se puede salir a producción | Preparar la documentación del RUC con anticipación y empezar este trámite primero |
| Meta rechaza o reclasifica las plantillas como *marketing* | Retraso o mayor costo | Redactar textos estrictamente informativos, sin promociones |
| Costo variable por volumen | Facturas más altas de lo previsto | Agrupar avisos, tope diario y pocos destinatarios |
| Cambios trimestrales de tarifas | El presupuesto queda desactualizado | Revisar la tabla oficial cada trimestre |
| Uso de librerías no oficiales | Bloqueo permanente del número | Usar solo la API oficial (opción A o B) |
| Filtración del token de acceso | Terceros podrían enviar mensajes a nombre del negocio | Guardarlo solo en variables de entorno del servidor (Vercel), nunca en el navegador ni en logs |
| Caída de WhatsApp o de Meta | Avisos que no llegan | Un fallo de WhatsApp nunca detiene una venta, y Telegram queda como respaldo |
| Mala calidad del número (bloqueos o reportes) | Limitación de envíos | Enviar solo a quienes dieron su consentimiento y solo avisos útiles |

---

## 8. Qué se necesita

### 8.1 Del cliente
- [ ] **Cuenta de Meta Business** (Business Portfolio) **verificada** con el RUC y los documentos de la empresa.
- [ ] **Número de teléfono dedicado.** No puede estar en uso en la app normal de WhatsApp ni en WhatsApp Business.
- [ ] **Tarjeta de crédito o débito** registrada en la cuenta de Meta para el cobro de mensajes.
- [ ] **Lista de destinatarios** (nombre y teléfono) y qué tipo de aviso recibe cada uno.
- [ ] **Consentimiento** de cada destinatario para recibir los mensajes.
- [ ] **Aprobación del presupuesto** mensual estimado.

### 8.2 Técnico (alcance de desarrollo)
- [ ] Crear la app en Meta for Developers con el producto WhatsApp.
- [ ] Generar un token permanente (System User) y configurar las variables de entorno en Vercel:
  - `WHATSAPP_PHONE_NUMBER_ID`
  - `WHATSAPP_ACCESS_TOKEN`
  - `WHATSAPP_APP_SECRET`
- [ ] Redactar las plantillas *utility* en español y enviarlas a aprobación: alerta de stock, recepción, traslado y resumen diario.
- [ ] Crear el canal de WhatsApp en el código, con la misma interfaz que Telegram.
- [ ] Crear una tabla de destinatarios (teléfono, avisos que recibe, activo o inactivo).
- [ ] Agregar la gestión de destinatarios y un botón "Probar" en `/admin/notificaciones`.
- [ ] Crear un webhook con firma verificada que reciba los estados de cada mensaje: enviado, entregado o fallido.
- [ ] Probar con el **número de prueba gratuito de Meta** antes de usar el número real.

---

## 9. Pasos para decidir y arrancar

1. **El cliente revisa este documento y aprueba el presupuesto mensual y el de desarrollo.**
2. El cliente consigue el número dedicado y crea la cuenta de Meta Business.
3. Se completa la **verificación del negocio**. Puede tardar varios días.
4. Se redactan las plantillas y se envían a aprobación de Meta.
5. Se desarrolla la integración y se prueba con el número de prueba de Meta.
6. Se pasa a producción con el número real y se monitorea el consumo del primer mes.

---

## 10. Fuentes

- Meta, precios oficiales de la plataforma de WhatsApp Business: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- Tarifas de referencia para Perú (terceros): https://www.useinvent.com/whatsapp-pricing/peru
- Gupshup, cambios de tarifas de octubre de 2026: https://partner-docs.gupshup.io/changelog/october-2026
