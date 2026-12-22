import { displayLocationName } from "@/domain/services/location-display";
import { Suspense } from "react";
import { getInventoryUseCase } from "@/application/use-cases/inventory/get-inventory";
import { WarehouseStockList } from "@/components/warehouse/warehouse-stock-list";
import { Skeleton } from "@/components/ui/skeleton";
import { inventoryRepository } from "@/infrastructure/repositories";

async function StockSection() {
  const { locations, stock } = await getInventoryUseCase(inventoryRepository);
  return (
    <WarehouseStockList
      locations={locations.map((l) => ({ id: l.id, name: displayLocationName(l.name) }))}
      stock={stock
        .filter((s) => s.isActive)
        .map((s) => ({
          productId: s.productId,
          productName: s.productName,
          categoryName: s.categoryName,
          byLocation: s.byLocation,
          minStock: s.minStock,
          criticalStock: s.criticalStock,
        }))}
    />
  );
}

// The Almacén's home: the stock, on the right of the menu.
export default function WarehouseHomePage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <StockSection />
    </Suspense>
  );
}
