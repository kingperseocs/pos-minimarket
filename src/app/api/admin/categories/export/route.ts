import { listCategoriesWithCountsUseCase } from "@/application/use-cases/categories/list-categories";
import { groupCategories } from "@/domain/services/categories";
import { storeDateKey } from "@/domain/value-objects/store-time";
import { userWithPermission } from "@/infrastructure/auth/guards";
import {
  buildXlsx,
  RECORD_DATE_COLUMNS,
  recordDates,
  xlsxResponse,
  type XlsxColumn,
} from "@/infrastructure/export/xlsx";
import { categoryRepository } from "@/infrastructure/repositories";
import { filterCategories, parseCategoryFilters } from "@/lib/category-filters";

const COLUMNS: XlsxColumn[] = [
  { header: "ID", width: 6 },
  { header: "Categoría", width: 26 },
  { header: "Tipo", width: 14 },
  { header: "Categoría principal", width: 22 },
  { header: "Productos", width: 10 },
  { header: "Productos activos", width: 10 },
  { header: "Proveedores que la reparten", width: 36 },
  { header: "Controla vencimiento", width: 12 },
  { header: "Avisa antes de vencer (días)", width: 14 },
  { header: "Estado", width: 10 },
  ...RECORD_DATE_COLUMNS,
];

// The categories table as on screen (same filters as /admin/categories):
// each main category followed by its subcategories.
export async function GET(request: Request) {
  const admin = await userWithPermission("manage");
  if (!admin) return new Response("No autorizado", { status: 401 });

  const filters = parseCategoryFilters(Object.fromEntries(new URL(request.url).searchParams));
  const categories = await listCategoriesWithCountsUseCase(categoryRepository);
  const { tree, totals, inherited } = filterCategories(categories, filters);
  const nameOf = new Map(categories.map((c) => [c.id, c.name]));

  const rows = groupCategories(tree.categories).map(({ category: c }) => {
    const total = totals.get(c.id);
    const suppliers = [...c.suppliers, ...(inherited.get(c.id) ?? [])];
    const supplierNames = [...new Set(suppliers.map((s) => s.name))];
    return [
      c.id,
      c.name,
      c.parentId === null ? "Principal" : "Subcategoría",
      c.parentId === null ? "" : nameOf.get(c.parentId),
      total?.products ?? c.productCount,
      total?.active ?? c.activeProductCount,
      supplierNames.join(", "),
      c.tracksExpiry ? "Sí" : "No",
      c.tracksExpiry ? c.expiryWarningDays : null,
      c.isActive ? "Activa" : "Inactiva",
      ...recordDates(c),
    ];
  });

  const workbook = await buildXlsx("Categorías", COLUMNS, rows);
  return xlsxResponse(workbook, `categorias-${storeDateKey(new Date())}`);
}
