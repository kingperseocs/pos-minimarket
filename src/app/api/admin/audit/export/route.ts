import { getAuditLogPageUseCase } from "@/application/use-cases/audit/get-audit-report";
import { AUDIT_EVENT_LABELS } from "@/domain/entities/audit";
import { USER_ROLE_LABELS, type UserRole } from "@/domain/entities/user";
import { storeDateKey, storeDayRange } from "@/domain/value-objects/store-time";
import { userWithPermission } from "@/infrastructure/auth/guards";
import { buildXlsx, exportDateTime, xlsxResponse, type XlsxColumn } from "@/infrastructure/export/xlsx";
import { auditRepository } from "@/infrastructure/repositories";
import {
  AUDIT_MODULE_LABELS,
  auditEventChanges,
  auditEventDescription,
  auditEventModule,
} from "@/lib/audit-log";
import { auditLogQuery, parseAuditLogFilters } from "@/lib/audit-log-filters";

// Up to a year at once, like the other audit exports.
const MAX_DAYS = 366;
// Far above a year of a store's events; keeps the server bounded.
const MAX_ROWS = 20_000;

const COLUMNS: XlsxColumn[] = [
  { header: "N° de registro", width: 10 },
  { header: "Fecha y hora", width: 18 },
  { header: "Módulo", width: 18 },
  { header: "Acción", width: 32 },
  { header: "Trabajador", width: 30 },
  { header: "DNI", width: 11 },
  { header: "Hecho por", width: 26 },
  { header: "Rol", width: 14 },
  { header: "IP", width: 16 },
  { header: "Descripción", width: 60 },
  { header: "Cambios", width: 70 },
  // When the server saved it: later than "Fecha y hora" if done offline.
  { header: "Fecha de creación", width: 18 },
];

// The "Registro de actividad" with the filters on screen (?q, ?modulo,
// ?accion, ?from, ?to), every page, one row per event.
export async function GET(request: Request) {
  const admin = await userWithPermission("manage");
  if (!admin) return new Response("No autorizado", { status: 401 });

  const today = storeDateKey(new Date());
  const filters = parseAuditLogFilters(Object.fromEntries(new URL(request.url).searchParams), today);
  const days = (new Date(filters.to).getTime() - new Date(filters.from).getTime()) / 86_400_000 + 1;
  if (days > MAX_DAYS) return new Response("Rango demasiado largo (máximo un año)", { status: 400 });

  const { rows: events } = await getAuditLogPageUseCase(auditRepository, {
    from: storeDayRange(filters.from).from,
    to: storeDayRange(filters.to).to,
    ...auditLogQuery(filters),
    page: 1,
    pageSize: MAX_ROWS,
  });

  const rows = events.map((event) => [
    event.id,
    exportDateTime(event.occurredAt),
    AUDIT_MODULE_LABELS[auditEventModule(event.type)],
    AUDIT_EVENT_LABELS[event.type] ?? event.type,
    event.workerName,
    event.workerDni,
    event.actorName ?? (event.workerName ? "El propio trabajador" : ""),
    event.actorRole ? (USER_ROLE_LABELS[event.actorRole as UserRole] ?? event.actorRole) : "",
    event.ip,
    auditEventDescription(event),
    auditEventChanges(event.type, event.payload)
      .map((c) => (c.before === "—" ? `${c.field}: ${c.after}` : `${c.field}: ${c.before} → ${c.after}`))
      .join(" · "),
    exportDateTime(event.createdAt),
  ]);

  const workbook = await buildXlsx("Auditoría", COLUMNS, rows);
  return xlsxResponse(workbook, `auditoria-${filters.from}_${filters.to}`);
}
