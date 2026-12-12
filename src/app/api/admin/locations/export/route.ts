import { displayLocationName } from "@/domain/services/location-display";
import { listLocationsUseCase } from "@/application/use-cases/locations/manage-locations";
import { directionsUrl, LOCATION_KIND_LABELS } from "@/domain/entities/location";
import { storeDateKey } from "@/domain/value-objects/store-time";
import { userWithPermission } from "@/infrastructure/auth/guards";
import {
  buildXlsx,
  exportDateTime,
  RECORD_DATE_COLUMNS,
  recordDates,
  xlsxResponse,
  type XlsxColumn,
} from "@/infrastructure/export/xlsx";
import { locationRepository } from "@/infrastructure/repositories";
import { filterLocations, parseLocationFilters } from "@/lib/location-filters";

const COLUMNS: XlsxColumn[] = [
  { header: "ID", width: 6 },
  { header: "Nombre", width: 26 },
  { header: "Tipo", width: 20 },
  { header: "Descripción", width: 32 },
  { header: "Dirección", width: 32 },
  { header: "Referencia", width: 26 },
  { header: "Latitud", width: 12 },
  { header: "Longitud", width: 12 },
  { header: "Cómo llegar", width: 36 },
  { header: "Código de máquina", width: 18 },
  { header: "Modelo", width: 16 },
  { header: "Canales", width: 10 },
  { header: "Contacto", width: 22 },
  { header: "Celular", width: 14 },
  { header: "Horario para reponer", width: 24 },
  { header: "Unidades en stock", width: 16 },
  { header: "Productos distintos", width: 16 },
  { header: "Último traslado", width: 18 },
  { header: "Fotos", width: 8 },
  { header: "Estado", width: 10 },
  ...RECORD_DATE_COLUMNS,
];

// The Ubicaciones cards as on screen (same filters), as an Excel workbook.
export async function GET(request: Request) {
  const admin = await userWithPermission("manage");
  if (!admin) return new Response("No autorizado", { status: 401 });

  const filters = parseLocationFilters(Object.fromEntries(new URL(request.url).searchParams));
  const locations = filterLocations(await listLocationsUseCase(locationRepository), filters);
  const rows = locations.map((l) => [
    l.id,
    displayLocationName(l.name),
    LOCATION_KIND_LABELS[l.kind],
    l.description,
    l.address,
    l.reference,
    l.latitude,
    l.longitude,
    directionsUrl(l),
    l.machineCode,
    l.machineModel,
    l.machineChannels,
    l.contactName,
    l.contactPhone,
    l.restockHours,
    l.stockUnits,
    l.stockProducts,
    l.lastTransferAt ? exportDateTime(l.lastTransferAt) : null,
    l.photos.length,
    l.isActive ? "Activa" : "Inactiva",
    ...recordDates({ createdAt: l.createdAt, updatedAt: l.updatedAt ?? undefined }),
  ]);
  const workbook = await buildXlsx("Ubicaciones", COLUMNS, rows);
  return xlsxResponse(workbook, `ubicaciones-${storeDateKey(new Date())}`);
}
