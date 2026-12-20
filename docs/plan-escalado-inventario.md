# Plan: registro de inventario "fácil" en móvil y web

Fecha: 2026-12-18 · Referencia: 4 videos de TikTok de @tecodline ("Redes y Sistemas", La Paz, Bolivia)

## 1. Qué muestran los videos

| Video | Mensaje (subtítulos) | Lo que se ve en pantalla |
|---|---|---|
| 7717176274749345031 (24 s) | "Manejar un sistema de inventario no es complicado… controla el cierre de caja de tus trabajadores… lo hacemos a tu medida" | App en un celular Android: **Punto de Venta** con buscador "Buscar o escanear…", botón de escaneo al lado, pestañas Todos / Promociones / Abarrotes, selector de **almacén** ("Almacén Casa"), catálogo en **cuadrícula con fotos** y botón "+ Agregar". Dashboard con Ventas brutas, Egresos y Ganancia neta (Hoy / Semana / Mes). |
| 7716026131169742088 (19 s) | "Necesitas controlar a tu personal, el inventario, la entrada de stock, el punto de venta" | **La misma interfaz** en dos laptops y un celular en un soporte, al mismo tiempo. Es una sola app responsive, no dos productos distintos. |
| 7713416541462629640 (17 s) | "Difícil es diseñarlo… tú solo disfrútalo. Pago único de $30" | El clave para tu pregunta: apunta el **celular al producto en el estante**. La **cámara se abre dentro de la pantalla de venta** (un visor encima de la cuadrícula, no a pantalla completa), lee el código de barras y agrega el producto. Botones "Escanear sig." / "Cerrar cámara" para seguir escaneando. Aparece un aviso tipo "¿Cómo vendes Aceite…?" para elegir la presentación. Carrito, "Completar venta" con teclado numérico y vuelto, "¡Venta exitosa!" con **Enviar por WhatsApp** / Imprimir ticket. |
| 7709187908728524040 (27 s) | "Pago único, sin mensualidades, funciona sin internet en tu computadora y en tu celular… busca, escanea y cobra… precio por mayor… impresora térmica… 2 días gratis" | Video promocional: panel web + celular, "Vende en segundos", módulo Inventario ("tu stock siempre al día"), rubros (repuestos, ropa, ferreterías…). |

## 2. Cómo lo hacen (la estrategia)

1. **Un solo código para web y móvil.** La misma pantalla se ve en laptop y celular. Lo más probable es que sea una app web responsive o PWA, quizá dentro de un contenedor Android (Capacitor o Flutter). Desde fuera no se sabe con certeza. Su argumento de venta es "funciona sin internet en tu computadora y en tu celular". **Tu sistema ya tiene eso** (Next.js + PWA con Serwist + IndexedDB).
2. **El celular es el escáner.** No hace falta lector externo: la cámara lee el código **dentro de la misma pantalla** y sigue escaneando seguido. Por eso el registro "parece fácil": caminas al estante, apuntas y listo.
3. **Catálogo con fotos en cuadrícula.** Se reconoce el producto por la imagen, no por el nombre. Tocas para agregarlo.
4. **Pocas preguntas en el momento.** Cuando un código tiene varias presentaciones, pregunta una sola cosa: "¿cómo lo vendes?".
5. **Cierres rápidos.** Venta exitosa → WhatsApp o ticket térmico.
6. **Venta:** pago único y barato, prueba de 2 días, venta por WhatsApp, "a medida". Es un producto para negocios pequeños, menos profundo que el tuyo.

## 3. Comparación con NavExpress (`pos-minimarket`)

| Capacidad | Ellos | NavExpress hoy |
|---|---|---|
| Web + móvil, offline | Sí | **Sí** (PWA, IndexedDB, `src/infrastructure/offline`) |
| Escaneo | **Cámara del celular** dentro de la pantalla | Solo **lector de anillo Bluetooth** en modo teclado (`src/hooks/use-scanner.ts`). Sin cámara. |
| Código desconocido | Pregunta y continúa | Aviso "scan-unknown"; hay que ir a admin a crear el producto |
| Fotos de producto | En todo el catálogo | Existe `imageUrl` + placeholder; no se captura foto al crear |
| Inventario | Básico ("stock al día") | **Mucho más completo**: ingresos, lotes/vencimientos, conteos, traslados, diferencias, auditoría |
| Facturación | Ticket | Comprobantes electrónicos SUNAT |

**Conclusión:** no te falta arquitectura, te falta **fricción baja en la captura**. Su ventaja está en la experiencia de uso (cámara + foto + menos pasos), no en el backend.

## 4. Plan por fases

### Fase 1 — La cámara como escáner (lo de mayor impacto)
- Componente `CameraScanner` con visor **dentro de la pantalla** (no modal a pantalla completa), en modo continuo y con pausa de ~1,2 s entre lecturas del mismo código.
- Motor: `BarcodeDetector` nativo (Chrome Android) y, como respaldo, `zxing-wasm` o `@zxing/browser` (iOS/Safari, escritorio). Formatos: EAN-13, EAN-8, UPC-A, Code128.
- **Usa el mismo callback** que `useScanner`, así POS, ingreso, conteo y traslados lo aprovechan sin reescribir lógica.
- Agregar `"camera"` a `CAPTURE_SOURCES` (`src/domain/value-objects/capture-source.ts`): sigue contando como escaneado, no digitado, para el reporte de auditoría.
- Reutilizar `scan-feedback` (sonido + vibración) y `ScanHint`.
- Requisitos: HTTPS (ya en Vercel), permiso de cámara, linterna opcional (`torch`) para estantes oscuros.

### Fase 2 — "Escanea → si no existe, créalo ahí mismo"
- Si se lee un código desconocido en **Almacén → Ingreso/Conteo**, abrir una hoja inferior con **3 campos**: nombre, precio, "¿cómo lo vendes?" (unidad / caja-display / granel). La categoría y lo demás son opcionales.
- **Foto con la misma cámara** (comprimida en el cliente a ~800 px WebP → S3, ya tienes `@aws-sdk/client-s3`).
- Opcional: prellenar el nombre consultando un catálogo público de códigos (p. ej. Open Food Facts).
- Offline: guardar el producto como borrador en IndexedDB con ID temporal y conciliarlo al sincronizar. `ensureBarcodeFree` resuelve los duplicados en el servidor.
- Permisos: solo almacén/admin pueden crear; el cajero solo ve "código no registrado, avisar".

### Fase 3 — Ingreso de mercadería 100 % móvil
- Flujo de una sola pantalla: escanear → stepper de cantidad (`QuantityStepper` ya existe) → lote/vencimiento solo si el producto lo exige → siguiente.
- "Modo ráfaga": escanear 5 veces el mismo producto suma 5.
- Foto de la factura del proveedor (ya hay `invoice-photo-field`).
- Conteo de inventario igual: ir por pasillo escaneando, y el sistema calcula las diferencias.

### Fase 4 — Pulido de la experiencia móvil
- Cuadrícula con fotos como vista por defecto en móvil y búsqueda + escaneo en la misma barra (como en el video).
- Instalación PWA guiada ("Agregar a pantalla de inicio").
- Enviar comprobante por **WhatsApp** (ya tienes `evolution-api` en el repo padre).
- Dashboard móvil "Hoy / Semana / Mes".

### Fase 5 — Escalar el sistema (solo NaveExpress)
**Decisión (2026-12-18):** el sistema es de uso interno de NaveExpress, no un SaaS. No se agrega multi-tenant ni catálogo compartido entre clientes. La entrega móvil es **solo PWA** (sin Capacitor ni tiendas de apps).
- Sincronización: cola de eventos idempotentes (ya la usas para ventas) extendida a altas de producto y movimientos de stock, con resolución de conflictos por versión.
- Ubicaciones (`locations`) siguen cubriendo varios almacenes o locales de NaveExpress.

## 4.1 Compatibilidad de la PWA: Android vs iOS

La misma PWA corre en ambos, pero no con las mismas capacidades:

| Función | Android (Chrome) | iOS (Safari, app instalada) | Qué hacer |
|---|---|---|---|
| Instalar | Aviso automático "Instalar app" | Manual: Compartir → "Agregar a inicio" | Pantalla de ayuda para iOS |
| Cámara (`getUserMedia`) | Sí | Sí (puede volver a pedir permiso) | — |
| Lector nativo `BarcodeDetector` | Sí | **No** | Respaldo con `zxing-wasm` (funciona en ambos) |
| Linterna (`torch`) | Sí | No confiable | Botón visible solo si el dispositivo la soporta |
| Vibración | Sí | **No** | Ya protegido en `scan-feedback.ts`; queda el sonido |
| Background Sync (sincronizar con la app cerrada) | Sí | **No** | `sync-engine.ts` ya sincroniza al volver la conexión con la app abierta: suficiente |
| Datos offline (IndexedDB) | Persistentes | Safari puede borrarlos si el sitio **no está instalado** y no se usa ~7 días | Instalar siempre la app + `navigator.storage.persist()` |
| Notificaciones push | Sí | Sí, desde iOS 16.4 y solo instalada | — |
| Impresora térmica Bluetooth (Web Bluetooth) | Sí | **No** | En iOS imprimir por red/USB desde PC o enviar el comprobante por WhatsApp |

**Recomendación:** equipos de almacén y caja con **Android**; iOS funciona para consulta, ventas y conteo, con las limitaciones de arriba.

## 5. Orden recomendado

1. Fase 1 (cámara) → se prueba en POS y en Almacén/Ingreso.
2. Fase 2 (alta rápida con foto) → es lo que hace "fácil" el registro.
3. Fase 3 (ingreso/conteo móvil).
4. Fase 4 (pulido móvil + guía de instalación iOS/Android).

## 6. Decisiones pendientes
- ¿El alta rápida la puede hacer cualquier almacenero o requiere aprobación del admin?
- ¿Se usará un catálogo público para prellenar o solo uno propio?
- ~~¿SaaS o solo NaveExpress?~~ → Resuelto: solo NaveExpress, PWA.
