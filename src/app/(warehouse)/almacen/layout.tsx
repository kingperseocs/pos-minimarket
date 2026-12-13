import { Suspense } from "react";
import { listPendingTransferRequestsUseCase } from "@/application/use-cases/inventory/transfer-requests";
import { receivingRepository } from "@/infrastructure/repositories";
import { WarehouseNav } from "@/components/warehouse/warehouse-nav";
import { WarehouseNotices } from "@/components/warehouse/warehouse-notices";

// The menu stays mounted while moving between Stock, Recibir, Trasladar and
// Conteo: only the right side changes. On a phone it becomes a row of tabs.
export default async function WarehouseSectionLayout({ children }: { children: React.ReactNode }) {
  // The badge on "Trasladar": the admin's requests waiting to be prepared.
  const pending = await listPendingTransferRequestsUseCase(receivingRepository).catch(() => []);
  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-6">
      <aside className="sticky top-0 z-10 -mx-4 flex flex-col gap-2 border-b bg-background/95 px-4 py-2 backdrop-blur lg:top-4 lg:mx-0 lg:gap-3 lg:rounded-2xl lg:border lg:bg-muted/40 lg:p-4 lg:backdrop-blur-none">
        <WarehouseNav pendingRequests={pending.length} />
        <Suspense fallback={null}>
          <WarehouseNotices />
        </Suspense>
      </aside>
      <section className="min-w-0">{children}</section>
    </div>
  );
}
