import { WarehouseIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { listPendingTransferRequestsUseCase } from "@/application/use-cases/inventory/transfer-requests";
import { listTransfersUseCase } from "@/application/use-cases/inventory/transfer-stock";
import { TRANSFER_STATUS_LABELS, type StockTransfer } from "@/domain/entities/receiving";
import { displayLocationName } from "@/domain/services/location-display";
import { loadTransferFormData } from "@/components/admin/inventory/form-data";
import { TransferRequestList } from "@/components/admin/inventory/transfer-request-list";
import { TransferForm } from "@/components/admin/inventory/transfer-form";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { receivingRepository } from "@/infrastructure/repositories";

async function TransferContent({
  destinationId,
  requestId,
}: {
  destinationId?: number;
  requestId?: number;
}) {
  const [{ products, destinations }, pending, transfers] = await Promise.all([
    loadTransferFormData(),
    listPendingTransferRequestsUseCase(receivingRepository),
    listTransfersUseCase(receivingRepository),
  ]);
  const request = pending.find((r) => r.id === requestId);
  const list = (
    <TransferRequestList
      requests={pending.filter((r) => r.id !== request?.id)}
      prepareHref={(id) => `/almacen/traslado?pedido=${id}`}
    />
  );
  return products.length === 0 ? (
    <EmptyState
      icon={WarehouseIcon}
      title="Almacén-Home está vacío"
      description="Primero ingresa la mercadería que llegó; luego podrás trasladarla a un punto de venta."
      action={
        <Button nativeButton={false} render={<Link href="/almacen/ingreso" />}>
          Ingresar mercadería
        </Button>
      }
    />
  ) : (
    <div className="flex flex-col gap-4">
      {list}
      <RecentTransfers transfers={transfers.slice(0, 5)} />
      <TransferForm
        // A fresh form for each request (its quantities and draft).
        key={request?.id ?? "free"}
        products={products}
        destinations={destinations}
        initialDestinationId={destinationId}
        doneHref="/almacen"
        request={request}
      />
    </div>
  );
}

export default async function WarehouseTransferPage({
  searchParams,
}: PageProps<"/almacen/traslado">) {
  const { a, pedido } = await searchParams;
  const destinationId = Number(Array.isArray(a) ? a[0] : a) || undefined;
  const requestId = Number(Array.isArray(pedido) ? pedido[0] : pedido) || undefined;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <h1 className="font-heading text-xl font-semibold">Trasladar a un punto</h1>
      </div>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <TransferContent destinationId={destinationId} requestId={requestId} />
      </Suspense>
    </div>
  );
}

const STATUS_ICON = { in_transit: "🚚", received: "✅", received_with_shortage: "⚠️" } as const;

// The keeper's last transfers: still on their way, or checked by the till.
function RecentTransfers({ transfers }: { transfers: StockTransfer[] }) {
  if (transfers.length === 0) return null;
  return (
    <details className="rounded-xl border p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        Últimos traslados
        {transfers.some((t) => t.status === "in_transit") && " · hay en camino"}
      </summary>
      <ul className="mt-2 flex flex-col gap-1">
        {transfers.map((t) => (
          <li key={t.id} className="flex justify-between gap-2">
            <span className="truncate">
              #{t.id} a {displayLocationName(t.toName)} ·{" "}
              {t.lines.reduce((sum, l) => sum + l.units, 0)} und
            </span>
            <span className="shrink-0 text-muted-foreground">
              {STATUS_ICON[t.status]} {TRANSFER_STATUS_LABELS[t.status]}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
