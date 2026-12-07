import { AUDIT_EVENT_LABELS, WORKER_AUDIT_EVENTS } from "@/domain/entities/audit";
import { USER_ROLE_LABELS, type UserRole } from "@/domain/entities/user";
import { storeDateKey, storeDayRange } from "@/domain/value-objects/store-time";
import { userWithPermission } from "@/infrastructure/auth/guards";
import { buildXlsx, exportDateTime, xlsxResponse, type XlsxColumn } from "@/infrastructure/export/xlsx";
import { auditRepository } from "@/infrastructure/repositories";
import { parseDateRange } from "@/lib/date-range";
import { workerEventDetail } from "@/lib/worker-history";

// Up to a year at once, like the attendance export.
const MAX_DAYS = 366;
// Far above a year of a store's worker events; keeps the server bounded.
const MAX_ROWS = 20_000;

const COLUMNS: XlsxColumn[] = [
  { header: "Fecha y hora", width: 18 },
  { header: "Evento", width: 30 },
  { header: "Trabajador", width: 32 },
  { header: "DNI", width: 11 },
  { header: "Empresa", width: 24 },
  { header: "Hecho por", width: 26 },
  { header: "Rol", width: 14 },
  { header: "Detalle", width: 60 },
  // When the server saved it: later than "Fecha y hora" if done offline.
  { header: "Fecha de creación", width: 18 },
];

const format = exportDateTime;

// Who registered, edited, approved, suspended or reactivated each worker
// and when, for the range in ?from=&to= (store days). "Fecha de creación"
// is later than "Fecha y hora" for what the till did without internet.
export async function GET(request: Request) {
  const admin = await userWithPermission("manage");
  if (!admin) return new Response("No autorizado", { status: 401 });

  const today = storeDateKey(new Date());
  const { from, to } = parseDateRange(Object.fromEntries(new URL(request.url).searchParams), today);
  const days = (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000 + 1;
  if (days > MAX_DAYS) return new Response("Rango demasiado largo (máximo un año)", { status: 400 });

  const events = await auditRepository.listEvents({
    from: storeDayRange(from).from,
    to: storeDayRange(to).to,
    types: WORKER_AUDIT_EVENTS,
    limit: MAX_ROWS,
  });

  const rows = events.map((event) => [
    format(event.occurredAt),
    AUDIT_EVENT_LABELS[event.type] ?? event.type,
    event.workerName,
    event.workerDni,
    event.workerCompany,
    event.actorName ?? "El propio trabajador",
    event.actorRole ? (USER_ROLE_LABELS[event.actorRole as UserRole] ?? event.actorRole) : "",
    workerEventDetail(event.type, event.payload),
    format(event.createdAt),
  ]);

  const workbook = await buildXlsx("Historial", COLUMNS, rows);
  return xlsxResponse(workbook, `historial-trabajadores-${from}_${to}`);
}
