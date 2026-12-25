// The audit log ("Auditoría" → "Registro de actividad") in plain language:
// which module each event belongs to, a one-line description, and the
// changes it carries as "Campo: antes → después" rows. Pure functions over
// the stored payload, so the page, the detail dialog and the Excel agree.

import {
  SUPPLIER_PAYMENT_METHOD_LABELS,
  type SupplierPaymentMethod,
} from "@/domain/entities/receiving";
import { AUDIT_EVENT_LABELS, type AuditEventType } from "@/domain/entities/audit";
import { LOCATION_KIND_LABELS, type LocationKind } from "@/domain/entities/inventory";
import { USER_ROLE_LABELS, type UserRole } from "@/domain/entities/user";
import { WORKER_STATUS_LABELS, type WorkerStatus } from "@/domain/entities/worker";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";
import { formatSoles } from "@/lib/money";
import { workerEventDetail } from "@/lib/worker-history";

export type AuditModule =
  | "sesion"
  | "trabajadores"
  | "descuentos"
  | "asistencia"
  | "caja"
  | "inventario"
  | "ubicaciones";

export const AUDIT_MODULES: AuditModule[] = [
  "sesion",
  "trabajadores",
  "descuentos",
  "asistencia",
  "caja",
  "inventario",
  "ubicaciones",
];

export const AUDIT_MODULE_LABELS: Record<AuditModule, string> = {
  sesion: "Sesión",
  trabajadores: "Trabajadores",
  descuentos: "Descuentos y metas",
  asistencia: "Asistencia y turnos",
  caja: "Caja",
  inventario: "Inventario y Almacén-Home",
  ubicaciones: "Ubicaciones",
};

// Exhaustive: a new event type does not compile until it has a module.
const EVENT_MODULES: Record<AuditEventType, AuditModule> = {
  user_login: "sesion",
  user_login_failed: "sesion",
  user_logout: "sesion",
  worker_pin_failed: "trabajadores",
  worker_registered: "trabajadores",
  worker_birth_date_updated: "trabajadores",
  worker_statement_failed: "trabajadores",
  worker_pin_reset_requested: "trabajadores",
  worker_approved: "trabajadores",
  worker_rejected: "trabajadores",
  worker_suspended: "trabajadores",
  worker_reactivated: "trabajadores",
  worker_name_updated: "trabajadores",
  worker_updated: "trabajadores",
  policy_changed: "descuentos",
  promo_discount_changed: "descuentos",
  goal_changed: "descuentos",
  courtesy_approved: "caja",
  courtesy_denied: "caja",
  sold_without_stock: "caja",
  sold_expired: "caja",
  worker_discount_line_changed: "caja",
  shift_opened_off_schedule: "caja",
  stock_adjusted: "inventario",
  product_created: "inventario",
  receipt_paid: "inventario",
  receipt_unpaid: "inventario",
  goods_received: "inventario",
  receipt_invoiced: "inventario",
  attendance_clock_in: "asistencia",
  attendance_clock_in_blocked: "asistencia",
  attendance_clock_in_outside_window: "asistencia",
  attendance_clock_out: "asistencia",
  attendance_added: "asistencia",
  attendance_correction_requested: "asistencia",
  attendance_correction_approved: "asistencia",
  attendance_correction_rejected: "asistencia",
  work_schedule_changed: "asistencia",
  work_shift_created: "asistencia",
  work_shift_updated: "asistencia",
  work_shift_deleted: "asistencia",
  work_shifts_pasted: "asistencia",
  work_shift_template_applied: "asistencia",
  clock_out_with_open_till: "asistencia",
  location_created: "ubicaciones",
  location_updated: "ubicaciones",
  location_deactivated: "ubicaciones",
  location_reactivated: "ubicaciones",
  transfer_requested: "inventario",
  transfer_request_cancelled: "inventario",
  transfer_dispatched: "inventario",
  transfer_received: "inventario",
  transfer_shortage_resolved: "inventario",
};

export function auditEventModule(type: AuditEventType): AuditModule {
  return EVENT_MODULES[type] ?? "caja";
}

export function auditEventTypesOf(module: AuditModule): AuditEventType[] {
  return (Object.keys(EVENT_MODULES) as AuditEventType[]).filter((t) => EVENT_MODULES[t] === module);
}

export const isAuditModule = (value: unknown): value is AuditModule =>
  AUDIT_MODULES.includes(value as AuditModule);

export const isAuditEventType = (value: unknown): value is AuditEventType =>
  typeof value === "string" && value in EVENT_MODULES;

// Types whose label contains the text ("sesión" → login, logout…), so the
// search box also finds events by what happened.
export function auditEventTypesMatching(text: string): AuditEventType[] {
  const needle = normalize(text);
  if (!needle) return [];
  return (Object.keys(AUDIT_EVENT_LABELS) as AuditEventType[]).filter((type) =>
    normalize(AUDIT_EVENT_LABELS[type]).includes(needle),
  );
}

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

// ── Values in plain language ─────────────────────────────────────────────

const FIELD_LABELS: Record<string, string> = {
  dni: "DNI",
  fullName: "Nombre",
  name: "Nombre",
  company: "Empresa",
  birthDate: "Fecha de nacimiento",
  badgePhotoKey: "Foto del fotocheck",
  status: "Estado",
  username: "Usuario",
  client: "Desde",
  role: "Rol",
  maxDiscountedUnitsPerDay: "Productos con descuento por día",
  pointsPerSol: "Puntos por cada S/ 1",
  redeemPointsPerSol: "Puntos que valen S/ 1 de descuento",
  minRedeemPoints: "Mínimo de puntos para canjear",
  birthdayGiftMaxAmount: "Tope del regalo de cumpleaños",
  barcode: "Código de barras",
  categoryName: "Categoría",
  priceSale: "Precio de venta",
  priceCost: "Precio de compra",
  percent: "Porcentaje",
  action: "Acción",
  month: "Mes",
  amount: "Monto",
  total: "Total",
  method: "Medio de pago",
  previousMethod: "Medio de pago anterior",
  docNumber: "N° de comprobante",
  docType: "Tipo de comprobante",
  lines: "Productos",
  units: "Unidades",
  scanned: "Escaneados",
  withInvoice: "Con factura",
  invoicePhoto: "Con foto de la factura",
  workDate: "Día de trabajo",
  clockIn: "Hora de entrada",
  clockOut: "Hora de salida",
  field: "Campo",
  reason: "Motivo",
  note: "Nota",
  lateMinutes: "Minutos de tardanza",
  earlyLeaveMinutes: "Minutos de salida anticipada",
  offline: "Sin internet",
  timeSuspicious: "Hora dudosa",
  deviceAt: "Hora del equipo",
  attemptedAt: "Hora del intento",
  opensAt: "Se podía marcar desde",
  scheduledStart: "Inicio del turno",
  scheduledEnd: "Fin del turno",
  startTime: "Hora de inicio",
  endTime: "Hora de fin",
  date: "Fecha",
  days: "Días",
  targetDates: "Fechas",
  overwrite: "Reemplazar existentes",
  created: "Creados",
  changed: "Cambiados",
  channel: "Dónde",
  gave: "Entregado",
  kind: "Tipo",
  description: "Descripción",
  address: "Dirección",
  reference: "Referencia",
  mapsUrl: "Enlace de Google Maps",
  latitude: "Latitud",
  longitude: "Longitud",
  machineCode: "Código de la máquina",
  machineModel: "Modelo de la máquina",
  machineChannels: "Canales de la máquina",
  contactName: "Contacto",
  contactPhone: "Teléfono de contacto",
  restockHours: "Horario para reponer",
  sortOrder: "Orden",
  photos: "Fotos",
  before: "Antes",
  after: "Después",
};

const MONEY_FIELDS = new Set([
  "amount",
  "total",
  "birthdayGiftMaxAmount",
  "priceSale",
  "priceCost",
]);
const CHANNELS: Record<string, string> = {
  online: "En caja",
  offline: "En caja, sin internet",
  "mis-puntos": "En «Mis puntos»",
};
const PROMO_ACTIONS: Record<string, string> = {
  created: "Creado",
  renamed: "Renombrado",
  activated: "Activado",
  deactivated: "Desactivado",
};

// Technical references that mean nothing to a person (shown elsewhere).
const isTechnicalKey = (key: string) =>
  /(^id$|Id$|Ids$|Uuid$|uuid$)/.test(key) || key === "gaps" || key === "items" || key === "input";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const dateTimeFormat = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: STORE_TIME_ZONE,
});

const fieldLabel = (key: string) => FIELD_LABELS[key] ?? key;

export function auditValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "number") return MONEY_FIELDS.has(key) ? formatSoles(value) : String(value);
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v !== "object" || v === null)) {
      return value.map((v) => auditValue(key, v)).join(", ") || "—";
    }
    return `${value.length} ${value.length === 1 ? "elemento" : "elementos"}`;
  }
  if (isRecord(value)) {
    return Object.entries(value)
      .filter(([k]) => !isTechnicalKey(k))
      .map(([k, v]) => `${fieldLabel(k)}: ${auditValue(k, v)}`)
      .join(" · ") || "—";
  }
  const text = String(value);
  if (key === "status") return WORKER_STATUS_LABELS[text as WorkerStatus] ?? text;
  if (key === "role") return USER_ROLE_LABELS[text as UserRole] ?? text;
  if (key === "kind") return LOCATION_KIND_LABELS[text as LocationKind] ?? text;
  if (key === "channel") return CHANNELS[text] ?? text;
  if (key === "action") return PROMO_ACTIONS[text] ?? text;
  if (key === "method" || key === "previousMethod") {
    return SUPPLIER_PAYMENT_METHOD_LABELS[text as SupplierPaymentMethod] ?? text;
  }
  if (key === "field") return fieldLabel(text);
  const date = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (date) return `${date[3]}/${date[2]}/${date[1]}`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) {
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime())) return dateTimeFormat.format(parsed);
  }
  return text;
}

// ── Changes ──────────────────────────────────────────────────────────────

export type AuditChange = { field: string; before: string; after: string };

const STATUS_EVENTS = new Set<AuditEventType>([
  "worker_approved",
  "worker_rejected",
  "worker_suspended",
  "worker_reactivated",
]);

function recordChanges(from: Record<string, unknown> | null, to: Record<string, unknown>): AuditChange[] {
  const changes: AuditChange[] = [];
  for (const key of Object.keys(to)) {
    if (isTechnicalKey(key) && key !== "badgePhotoKey") continue;
    const before = from?.[key];
    if (from && JSON.stringify(before) === JSON.stringify(to[key])) continue;
    if (key === "badgePhotoKey") {
      changes.push({ field: fieldLabel(key), before: before ? "Tenía foto" : "—", after: to[key] ? (before ? "Cambiada" : "Agregada") : "Quitada" });
      continue;
    }
    changes.push({ field: fieldLabel(key), before: from ? auditValue(key, before) : "—", after: auditValue(key, to[key]) });
  }
  return changes;
}

// What changed, field by field. Events that only happened (a login, a
// clock-in) list their data with an empty "before".
export function auditEventChanges(type: AuditEventType, payload: Record<string, unknown>): AuditChange[] {
  const { from, to, before, after } = payload;

  if (isRecord(to) && (isRecord(from) || from == null)) return recordChanges(isRecord(from) ? from : null, to);
  if (isRecord(after) && (isRecord(before) || before == null)) {
    return recordChanges(isRecord(before) ? before : null, after);
  }

  if ("field" in payload && "newValue" in payload) {
    const field = String(payload.field);
    const rows: AuditChange[] = [
      { field: fieldLabel(field), before: auditValue(field, payload.oldValue), after: auditValue(field, payload.newValue) },
    ];
    for (const key of ["workDate", "reason", "note"]) {
      if (payload[key]) rows.push({ field: fieldLabel(key), before: "—", after: auditValue(key, payload[key]) });
    }
    return rows;
  }

  if ("to" in payload || "from" in payload) {
    if (STATUS_EVENTS.has(type)) {
      return [{ field: "Estado", before: auditValue("status", from), after: auditValue("status", to) }];
    }
    if (type === "goal_changed") {
      const previous = isRecord(from) ? from.amount : from;
      const rows = [{ field: "Meta del mes", before: auditValue("amount", previous), after: auditValue("amount", to) }];
      if (payload.month) rows.unshift({ field: "Mes", before: "—", after: String(payload.month) });
      return rows;
    }
    const key = type === "worker_birth_date_updated" ? "birthDate" : type === "worker_name_updated" ? "fullName" : "value";
    const rows = [{ field: key === "value" ? "Valor" : fieldLabel(key), before: auditValue(key, from), after: auditValue(key, to) }];
    if (type === "promo_discount_changed" && payload.percent !== undefined) {
      rows.push({ field: "Porcentaje", before: "—", after: `${String(payload.percent)}%` });
    }
    return rows;
  }

  return Object.entries(payload)
    .filter(([key, value]) => !isTechnicalKey(key) && value !== null && value !== undefined && value !== "")
    .map(([key, value]) => ({ field: fieldLabel(key), before: "—", after: auditValue(key, value) }));
}

// ── One-line description ─────────────────────────────────────────────────

const WORKER_EVENT_TYPES = new Set<AuditEventType>([
  "worker_registered",
  "worker_approved",
  "worker_rejected",
  "worker_suspended",
  "worker_reactivated",
  "worker_updated",
  "worker_name_updated",
  "worker_birth_date_updated",
  "worker_pin_failed",
  "worker_pin_reset_requested",
  "worker_statement_failed",
]);

// "Promo fin de mes · 30% — creado" (renames show the old name too).
function promoChangeDetail(payload: Record<string, unknown>) {
  const action = (PROMO_ACTIONS[String(payload.action ?? "")] ?? "Modificado").toLowerCase();
  const percent = payload.percent !== undefined ? ` · ${String(payload.percent)}%` : "";
  if (payload.action === "renamed") {
    return `${String(payload.from)} → ${String(payload.to)}${percent} — ${action}`;
  }
  return `${String(payload.name ?? "")}${percent} — ${action}`;
}

// "Ingreso #12 · F001-123 · S/ 211.60 · Yape/Plin".
function receiptPaymentDetail(payload: Record<string, unknown>) {
  const method = SUPPLIER_PAYMENT_METHOD_LABELS[
    String(payload.method ?? payload.previousMethod ?? "") as SupplierPaymentMethod
  ];
  return [
    `Ingreso #${String(payload.receiptId)}`,
    payload.docNumber ? String(payload.docNumber) : null,
    typeof payload.total === "number" ? formatSoles(payload.total) : null,
    method,
  ]
    .filter(Boolean)
    .join(" · ");
}

// "Ingreso #7 · 2 productos · 72 und · 1 escaneado · con foto".
const RESOLUTION_TEXT: Record<string, string> = {
  written_off: "merma",
  found_store: "apareció en Corpac-Hco",
  returned_warehouse: "regresó a Almacén-Home",
};

// "Traslado #34 · Pedido #12 · 3 productos · 52 und · en camino".
function transferDetail(type: AuditEventType, payload: Record<string, unknown>) {
  const lines = Number(payload.lines ?? 0);
  const products = lines > 0 ? `${lines} ${lines === 1 ? "producto" : "productos"}` : null;
  const units = payload.units !== undefined ? `${String(payload.units)} und` : null;
  switch (type) {
    case "transfer_requested":
      return [`Pedido #${String(payload.requestId)}`, products, units].filter(Boolean).join(" · ");
    case "transfer_request_cancelled":
      return `Pedido #${String(payload.requestId)}`;
    case "transfer_dispatched":
      return [
        `Traslado #${String(payload.transferId)}`,
        payload.requestId ? `Pedido #${String(payload.requestId)}` : "sin pedido",
        products,
        units,
        payload.inTransit ? "en camino" : "entregado",
      ]
        .filter(Boolean)
        .join(" · ");
    case "transfer_received": {
      const missing = Number(payload.missingUnits ?? 0);
      return [
        `Traslado #${String(payload.transferId)}`,
        missing > 0 ? `faltan ${missing} und` : "todo conforme",
      ].join(" · ");
    }
    default:
      return [
        `Traslado #${String(payload.transferId)}`,
        `${String(payload.productName ?? "")} × ${String(payload.missing ?? 0)}`,
        RESOLUTION_TEXT[String(payload.status)] ?? null,
      ]
        .filter(Boolean)
        .join(" · ");
  }
}

function goodsReceivedDetail(payload: Record<string, unknown>) {
  const lines = Number(payload.lines ?? 0);
  const scanned = Number(payload.scanned ?? 0);
  return [
    `Ingreso #${String(payload.receiptId)}`,
    `${lines} ${lines === 1 ? "producto" : "productos"}`,
    `${String(payload.units ?? 0)} und`,
    payload.withInvoice
      ? "con factura"
      : scanned > 0
        ? `${scanned} escaneado${scanned === 1 ? "" : "s"}`
        : "sin escanear",
    payload.invoicePhoto ? "con foto" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

// A received line whose invoice charged more (or less) than what arrived.
export function hasInvoiceGaps(payload: Record<string, unknown>) {
  return Array.isArray(payload.gaps) && payload.gaps.length > 0;
}

// "Ingreso #7 · F016-5981 · S/ 567.00 · 1 diferencia".
function receiptInvoicedDetail(payload: Record<string, unknown>) {
  const gaps = Array.isArray(payload.gaps) ? payload.gaps.length : 0;
  return [
    `Ingreso #${String(payload.receiptId)}`,
    payload.docNumber ? String(payload.docNumber) : null,
    typeof payload.total === "number" ? formatSoles(payload.total) : null,
    gaps > 0 ? `${gaps} ${gaps === 1 ? "diferencia" : "diferencias"} con lo que llegó` : "coincide",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function auditEventDescription(event: {
  type: AuditEventType;
  payload: Record<string, unknown>;
  actorName?: string | null;
  workerName?: string | null;
}): string {
  const { type, payload } = event;
  switch (type) {
    case "user_login":
      return `Inicio de sesión — ${event.actorName ?? String(payload.username ?? "")}${
        payload.role ? ` (${auditValue("role", payload.role)})` : ""
      }`;
    case "user_login_failed":
      return payload.username
        ? `Clave incorrecta o usuario inactivo — usuario «${String(payload.username)}»`
        : "Datos de acceso incompletos";
    case "user_logout":
      return `Cierre de sesión — ${event.actorName ?? ""}`.trim();
    case "promo_discount_changed":
      return promoChangeDetail(payload);
    case "receipt_paid":
    case "receipt_unpaid":
      return receiptPaymentDetail(payload);
    case "product_created":
      // "Chocolate Sublime · S/ 2.50 · Chocolates".
      return [
        payload.name ? String(payload.name) : null,
        typeof payload.priceSale === "number" ? formatSoles(payload.priceSale) : null,
        payload.categoryName ? String(payload.categoryName) : null,
      ]
        .filter(Boolean)
        .join(" · ");
    case "goods_received":
      return goodsReceivedDetail(payload);
    case "receipt_invoiced":
      return receiptInvoicedDetail(payload);
    case "transfer_requested":
    case "transfer_request_cancelled":
    case "transfer_dispatched":
    case "transfer_received":
    case "transfer_shortage_resolved":
      return transferDetail(type, payload);
    case "worker_discount_line_changed":
      // "Galleta Ritz: 30% → 20% (−S/ 1.56) — Juan Pérez".
      return [
        `${String(payload.productName ?? "")}: ${String(payload.fromPercent ?? 0)}% → ${String(payload.toPercent ?? 0)}%${
          typeof payload.discountAmount === "number" ? ` (−${formatSoles(payload.discountAmount)})` : ""
        }`,
        event.workerName,
      ]
        .filter(Boolean)
        .join(" — ");
  }
  if (WORKER_EVENT_TYPES.has(type)) {
    const detail = workerEventDetail(type, payload);
    return [event.workerName, detail].filter(Boolean).join(" — ");
  }
  const changes = auditEventChanges(type, payload)
    .slice(0, 3)
    .map((c) => (c.before === "—" ? `${c.field}: ${c.after}` : `${c.field}: ${c.before} → ${c.after}`));
  return changes.join(" · ");
}
