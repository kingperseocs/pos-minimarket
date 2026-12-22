import { getExpiringLotsUseCase } from "@/application/use-cases/inventory/get-inventory";
import { getLowStockAlertsUseCase } from "@/application/use-cases/inventory/get-low-stock";
import { listTransfersNeedingAttentionUseCase } from "@/application/use-cases/inventory/receive-transfer";
import { getRestockSuggestionsUseCase } from "@/application/use-cases/inventory/transfer-requests";
import { staleTransfers } from "@/domain/services/transfer-notices";
import { inventoryRepository, receivingRepository } from "@/infrastructure/repositories";
import { NotificationsBell } from "./notifications-bell";

// The bell with what is running out and the lots expired or about to, read
// on each render of the admin layout (sales, transfers and receptions
// revalidate it).
export async function LowStockBell() {
  const [alerts, expiring, transfers, restock] = await Promise.all([
    getLowStockAlertsUseCase(inventoryRepository).catch((error) => {
      console.error("No se pudo calcular el stock bajo", error);
      return [];
    }),
    getExpiringLotsUseCase(inventoryRepository).catch((error) => {
      console.error("No se pudieron leer los lotes por vencer", error);
      return null;
    }),
    // Transfers on their way (with or without a request) and shortages.
    listTransfersNeedingAttentionUseCase(receivingRepository).catch((error) => {
      console.error("No se pudieron leer los traslados", error);
      return [];
    }),
    // What can be asked of the Almacén right from the bell.
    getRestockSuggestionsUseCase({ inventory: inventoryRepository, receiving: receivingRepository }).catch(
      (error) => {
        console.error("No se pudieron calcular las reposiciones", error);
        return { storeId: null, items: [] };
      },
    ),
  ]);
  return (
    <NotificationsBell
      alerts={alerts}
      expiring={expiring ?? undefined}
      transfers={transfers}
      restock={restock}
      // ⏳ On their way for over 2 hours: the kiosk forgot to check them.
      staleTransferIds={staleTransfers(transfers, new Date()).map((t) => t.id)}
    />
  );
}
