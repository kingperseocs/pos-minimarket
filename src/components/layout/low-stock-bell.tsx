import { getExpiringLotsUseCase } from "@/application/use-cases/inventory/get-inventory";
import { getLowStockAlertsUseCase } from "@/application/use-cases/inventory/get-low-stock";
import { inventoryRepository } from "@/infrastructure/repositories";
import { NotificationsBell } from "./notifications-bell";

// The bell with what is running out and the lots expired or about to, read
// on each render of the admin layout (sales, transfers and receptions
// revalidate it).
export async function LowStockBell() {
  const [alerts, expiring] = await Promise.all([
    getLowStockAlertsUseCase(inventoryRepository).catch((error) => {
      console.error("No se pudo calcular el stock bajo", error);
      return [];
    }),
    getExpiringLotsUseCase(inventoryRepository).catch((error) => {
      console.error("No se pudieron leer los lotes por vencer", error);
      return null;
    }),
  ]);
  return <NotificationsBell alerts={alerts} expiring={expiring ?? undefined} />;
}
