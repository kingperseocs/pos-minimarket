import { lowStockAlerts } from "@/domain/services/stock-alert";
import type { InventoryRepository } from "@/domain/repositories/inventory-repository";

// What is running out right now, read live from the balances: the Tienda
// (traslada del Almacén) and the Almacén (pídele al proveedor).
export async function getLowStockAlertsUseCase(repo: InventoryRepository) {
  const [locations, stock] = await Promise.all([repo.listLocations(), repo.listStock()]);
  return lowStockAlerts(stock, {
    storeId: locations.find((l) => l.kind === "store")?.id,
    warehouseId: locations.find((l) => l.kind === "warehouse")?.id,
  });
}
