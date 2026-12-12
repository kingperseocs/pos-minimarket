import { ArrowLeftIcon, PackageOpenIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { getInventoryUseCase } from "@/application/use-cases/inventory/get-inventory";
import { StockLevelsTable } from "@/components/admin/inventory/stock-levels-table";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/empty-state";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Button } from "@/components/ui/button";
import { inventoryRepository } from "@/infrastructure/repositories";

async function StockLevelsContent() {
  const { locations, stock } = await getInventoryUseCase(inventoryRepository);
  // The traffic light judges the Tienda and the Almacén; machines aren't (yet).
  const storeIds = locations.filter((l) => l.kind === "store").map((l) => l.id);
  const warehouseIds = locations.filter((l) => l.kind === "warehouse").map((l) => l.id);
  const unitsAt = (byLocation: Record<number, number>, ids: number[]) =>
    ids.length === 0 ? null : ids.reduce((sum, id) => sum + (byLocation[id] ?? 0), 0);

  const active = stock.filter((s) => s.isActive);
  const categories = [...new Map(active.map((s) => [s.categoryId, s.categoryName])).entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Niveles de stock"
        description="Define, producto por producto, desde cuántas unidades se pinta amarillo (mínimo) y naranja (crítico). Sin unidades es rojo; por encima del mínimo, verde."
        action={
          <Button variant="outline" nativeButton={false} render={<Link href="/admin/inventory" />}>
            <ArrowLeftIcon data-icon="inline-start" />
            Inventario
          </Button>
        }
      />
      {active.length === 0 ? (
        <EmptyState
          icon={PackageOpenIcon}
          title="Aún no hay productos"
          description="Registra tus productos para definir sus niveles de stock."
        />
      ) : (
        <StockLevelsTable
          categories={categories}
          rows={active.map((s) => ({
            productId: s.productId,
            productName: s.productName,
            categoryId: s.categoryId,
            categoryName: s.categoryName,
            trackStock: s.trackStock,
            storeUnits: unitsAt(s.byLocation, storeIds),
            warehouseUnits: unitsAt(s.byLocation, warehouseIds),
            minStockOverride: s.minStockOverride,
            criticalStockOverride: s.criticalStockOverride,
            categoryMinStock: s.categoryMinStock,
            categoryCriticalStock: s.categoryCriticalStock,
          }))}
        />
      )}
    </div>
  );
}

export default function StockLevelsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StockLevelsContent />
    </Suspense>
  );
}
