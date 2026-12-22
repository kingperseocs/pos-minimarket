import { getExpiringLotsUseCase } from "@/application/use-cases/inventory/get-inventory";
import { listReceiptsUseCase } from "@/application/use-cases/inventory/receive-goods";
import { listPendingTransferRequestsUseCase } from "@/application/use-cases/inventory/transfer-requests";
import { expiryInfo } from "@/domain/services/expiry";
import { storeDateKey } from "@/domain/value-objects/store-time";
import { inventoryRepository, receivingRepository } from "@/infrastructure/repositories";
import { WarehouseNotice } from "./warehouse-nav";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// What needs attention, under the menu: expired or expiring lots and today's
// receptions. Each opens its detail on the right; hidden when there's none.
export async function WarehouseNotices() {
  const today = storeDateKey(new Date());
  const [expiring, receipts, requests] = await Promise.all([
    getExpiringLotsUseCase(inventoryRepository),
    listReceiptsUseCase(receivingRepository),
    listPendingTransferRequestsUseCase(receivingRepository),
  ]);
  const expired = expiring.lots.filter(
    (lot) => expiryInfo(lot.expiresAt, expiring.todayKey, lot.warningDays).status === "expired",
  ).length;
  const soon = expiring.lots.length - expired;
  const todays = receipts.filter((r) => storeDateKey(r.receivedAt) === today);
  const waiting = todays.filter((r) => r.invoiceStatus === "pending").length;

  if (expiring.lots.length === 0 && todays.length === 0 && requests.length === 0) return null;

  return (
    <div className="mb-4 flex gap-2 overflow-x-auto md:mb-0 lg:flex-col lg:overflow-visible">
      {requests.length > 0 && (
        <WarehouseNotice
          href="/almacen/traslado"
          tone={requests.some((r) => r.priority === "high") ? "red" : "amber"}
          icon="requests"
        >
          📝 {plural(requests.length, "pedido por preparar", "pedidos por preparar")}
          {requests.some((r) => r.priority === "high") &&
            ` · ${requests.filter((r) => r.priority === "high").length} 🔴 alta`}
        </WarehouseNotice>
      )}
      {expiring.lots.length > 0 && (
        <WarehouseNotice href="/almacen/por-vencer" tone={expired > 0 ? "red" : "amber"} icon="expiry">
          {[
            expired > 0 && plural(expired, "lote vencido", "lotes vencidos"),
            soon > 0 && plural(soon, "lote por vencer", "lotes por vencer"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </WarehouseNotice>
      )}
      {todays.length > 0 && (
        <WarehouseNotice href="/almacen/recepciones" tone="sky" icon="receptions">
          {plural(todays.length, "recepción hoy", "recepciones hoy")}
          {waiting > 0 && ` · ${waiting} esperando factura`}
        </WarehouseNotice>
      )}
    </div>
  );
}
