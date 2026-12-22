import { listActiveCategoriesUseCase } from "@/application/use-cases/categories/list-categories";
import { listSuppliersUseCase } from "@/application/use-cases/suppliers/save-supplier";
import { formatDeliverySchedule } from "@/domain/entities/supplier";
import { storeDateKey } from "@/domain/value-objects/store-time";
import { userWithPermission } from "@/infrastructure/auth/guards";
import {
  categoryRepository,
  supplierRepository,
} from "@/infrastructure/repositories";
import {
  buildXlsx,
  RECORD_DATE_COLUMNS,
  recordDates,
  xlsxResponse,
  type XlsxColumn,
} from "@/infrastructure/export/xlsx";
import { filterSuppliers, parseSupplierFilters } from "@/lib/supplier-filters";

const COLUMNS: XlsxColumn[] = [
  { header: "ID", width: 6 },
  { header: "RUC", width: 14 },
  { header: "Razón social", width: 32 },
  { header: "Nombre comercial", width: 22 },
  { header: "Categorías", width: 26 },
  { header: "Vendedor", width: 22 },
  { header: "Celular vendedor", width: 16 },
  { header: "Correo", width: 26 },
  { header: "Dirección", width: 32 },
  { header: "Contacto reclamos", width: 22 },
  { header: "Celular reclamos", width: 16 },
  { header: "Pedido (días y horario)", width: 28 },
  { header: "Reparto (días y horario)", width: 28 },
  { header: "Chofer", width: 20 },
  { header: "Celular chofer", width: 16 },
  { header: "Bancos", width: 20 },
  { header: "Yape/Plin", width: 14 },
  { header: "Crédito (días)", width: 14 },
  { header: "Catálogo", width: 30 },
  { header: "Observaciones", width: 36 },
  { header: "Estado", width: 10 },
  ...RECORD_DATE_COLUMNS,
];

// The suppliers table as on screen (same filters as /admin/suppliers),
// as an Excel workbook (.xlsx).
export async function GET(request: Request) {
  const admin = await userWithPermission("manage");
  if (!admin) return new Response("No autorizado", { status: 401 });

  const filters = parseSupplierFilters(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const [suppliers, categories] = await Promise.all([
    listSuppliersUseCase(supplierRepository),
    listActiveCategoriesUseCase(categoryRepository),
  ]);
  const rows = filterSuppliers(suppliers, categories, filters).map((s) => [
    s.id,
    s.ruc,
    s.businessName,
    s.tradeName,
    s.categories.map((c) => c.name).join(", "),
    s.contactName,
    s.phone,
    s.email,
    s.address,
    s.claimsContactName,
    s.claimsPhone,
    formatDeliverySchedule(s.orderDays, s.orderTimeFrom, s.orderTimeTo),
    formatDeliverySchedule(
      s.deliveryDays,
      s.deliveryTimeFrom,
      s.deliveryTimeTo,
    ),
    s.driverName,
    s.driverPhone,
    s.banks,
    s.acceptsYapePlin ? (s.yapePlinPhone ?? "Sí") : "No",
    s.givesCredit ? (s.creditDays ?? "Sí") : "No",
    s.catalogUrl,
    s.notes,
    s.isActive ? "Activo" : "Inactivo",
    ...recordDates(s),
  ]);
  const workbook = await buildXlsx("Proveedores", COLUMNS, rows);
  return xlsxResponse(workbook, `proveedores-${storeDateKey(new Date())}`);
}
