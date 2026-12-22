import { Suspense } from "react";
import { getExpiringLotsUseCase } from "@/application/use-cases/inventory/get-inventory";
import { ExpiringLotsPanel } from "@/components/admin/inventory/expiring-lots-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { inventoryRepository } from "@/infrastructure/repositories";

async function ExpiringContent() {
  const expiring = await getExpiringLotsUseCase(inventoryRepository);
  return <ExpiringLotsPanel lots={expiring.lots} todayKey={expiring.todayKey} forWarehouse />;
}

// Lots expired or about to: what to put in front, put on offer or return.
export default function WarehouseExpiringPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
      <ExpiringContent />
    </Suspense>
  );
}
