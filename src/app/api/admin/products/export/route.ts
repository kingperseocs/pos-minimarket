import { listCategoriesWithCountsUseCase } from "@/application/use-cases/categories/list-categories";
import { getInventoryUseCase } from "@/application/use-cases/inventory/get-inventory";
import { listAllProductsUseCase } from "@/application/use-cases/products/list-products";
import { listPresentationsUseCase } from "@/application/use-cases/products/save-presentation";
import { IGV_AFFECTATION_LABELS } from "@/domain/entities/sale-document";
import { formatNetContent } from "@/domain/services/packaging";
import { round2 } from "@/domain/value-objects/money";
import { storeDateKey } from "@/domain/value-objects/store-time";
import { userWithPermission } from "@/infrastructure/auth/guards";
import {
  buildXlsx,
  RECORD_DATE_COLUMNS,
  recordDates,
  xlsxResponse,
  type XlsxColumn,
} from "@/infrastructure/export/xlsx";
import {
  categoryRepository,
  inventoryRepository,
  presentationRepository,
  productRepository,
} from "@/infrastructure/repositories";
import { filterProducts, parseProductFilters } from "@/lib/product-filters";

const COLUMNS: XlsxColumn[] = [
  { header: "ID", width: 6 },
  { header: "Producto", width: 34 },
  { header: "Contenido", width: 11 },
  { header: "Categoría", width: 20 },
  { header: "Código de barras", width: 16 },
  { header: "Presentaciones (unidades)", width: 30 },
  { header: "Códigos de proveedor", width: 20 },
  { header: "Precio de compra (S/)", width: 14 },
  { header: "Precio de venta (S/)", width: 14 },
  { header: "Utilidad por unidad (S/)", width: 14 },
  { header: "Utilidad sobre costo (%)", width: 14 },
  { header: "Stock (unidades)", width: 12 },
  { header: "Afectación IGV", width: 18 },
  { header: "Estado", width: 10 },
  ...RECORD_DATE_COLUMNS,
];

// The products table as on screen (same filters as /admin/products), as an
// Excel workbook. Amounts are numbers, so they can be added up in Excel.
export async function GET(request: Request) {
  const admin = await userWithPermission("manage");
  if (!admin) return new Response("No autorizado", { status: 401 });

  const filters = parseProductFilters(Object.fromEntries(new URL(request.url).searchParams));
  const [products, categories, inventory, presentations] = await Promise.all([
    listAllProductsUseCase(productRepository),
    listCategoriesWithCountsUseCase(categoryRepository),
    getInventoryUseCase(inventoryRepository),
    listPresentationsUseCase(presentationRepository),
  ]);
  // Total units across Almacén + Tienda; empty until the first count.
  const stockById = new Map(inventory.stock.map((s) => [s.productId, s.trackStock ? s.total : null]));
  const { visible } = filterProducts(products, categories, presentations, filters);

  const rows = visible.map((p) => {
    const packs = presentations.filter((x) => x.productId === p.id);
    const profit = p.priceCost === null ? null : round2(p.priceSale - p.priceCost);
    const margin =
      profit === null || !p.priceCost ? null : round2((profit / p.priceCost) * 100);
    return [
      p.id,
      p.name,
      formatNetContent(p.netContent, p.netContentUnit),
      p.categoryName,
      p.barcode,
      packs.map((x) => `${x.name} ×${x.unitsTotal}`).join(", "),
      packs.map((x) => x.supplierCode).filter(Boolean).join(", "),
      p.priceCost,
      p.priceSale,
      profit,
      margin,
      stockById.get(p.id) ?? null,
      IGV_AFFECTATION_LABELS[p.igvAffectation] ?? p.igvAffectation,
      p.isActive ? "Activo" : "Inactivo",
      ...recordDates(p),
    ];
  });

  const workbook = await buildXlsx("Productos", COLUMNS, rows);
  return xlsxResponse(workbook, `productos-${storeDateKey(new Date())}`);
}
