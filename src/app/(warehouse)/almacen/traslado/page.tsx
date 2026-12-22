import { WarehouseIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import {
  getRestockSuggestionsUseCase,
  listPendingTransferRequestsUseCase,
} from "@/application/use-cases/inventory/transfer-requests";
import { restockTransferLines } from "@/domain/services/transfer-request";
import { loadTransferFormData } from "@/components/admin/inventory/form-data";
import { TransferRequestPicker } from "@/components/admin/inventory/transfer-request-picker";
import { TransferForm } from "@/components/admin/inventory/transfer-form";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { inventoryRepository, receivingRepository } from "@/infrastructure/repositories";

async function TransferContent({
  destinationId,
  requestIds,
  free,
}: {
  destinationId?: number;
  // Chosen with ?pedidos=2,3 (or the old ?pedido=2).
  requestIds: number[];
  // "Sin pedido": don't open the most urgent request on its own.
  free: boolean;
}) {
  const [{ products, destinations }, pending] = await Promise.all([
    loadTransferFormData(),
    listPendingTransferRequestsUseCase(receivingRepository),
  ]);
  // The ones chosen; else, unless a free transfer was chosen, every pending
  // one for the point of the most urgent (they come sorted by priority), so
  // they all go in one transfer. Only one point per transfer.
  const chosen =
    requestIds.length > 0
      ? pending.filter((r) => requestIds.includes(r.id))
      : free
        ? []
        : pending.filter((r) => r.toLocationId === pending[0]?.toLocationId);
  const requests = chosen.filter((r) => r.toLocationId === chosen[0]?.toLocationId);
  const request = requests[0];
  // With no request: what is running out at the point, already listed.
  const destination =
    destinations.find((d) => d.id === destinationId) ??
    destinations.find((d) => d.kind === "store") ??
    destinations[0];
  const suggestions =
    !request && destination && products.length > 0
      ? restockTransferLines(
          (
            await getRestockSuggestionsUseCase(
              { inventory: inventoryRepository, receiving: receivingRepository },
              destination.id,
            )
          ).items,
          products,
        )
      : [];
  const openIds = requests.map((r) => r.id);
  const list = (
    <TransferRequestPicker
      key={openIds.join(",")}
      requests={pending}
      openIds={openIds}
      basePath="/almacen/traslado"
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
      {request && (
        <p className="text-sm text-muted-foreground">
          ¿Llevas algo que nadie pidió?{" "}
          <Link href="/almacen/traslado?libre=1" className="font-medium text-primary underline-offset-4 hover:underline">
            Traslado sin pedido
          </Link>
        </p>
      )}
      <TransferForm
        // A fresh form for each request or point (its quantities and draft).
        key={request ? `requests-${openIds.join("-")}` : `free-${destination?.id ?? "none"}`}
        products={products}
        destinations={destinations}
        initialDestinationId={destination?.id}
        doneHref="/almacen"
        requests={requests}
        suggestions={suggestions}
        destinationHref="/almacen/traslado?libre=1&a="
      />
    </div>
  );
}

export default async function WarehouseTransferPage({
  searchParams,
}: PageProps<"/almacen/traslado">) {
  const { a, pedido, pedidos, libre } = await searchParams;
  const destinationId = Number(Array.isArray(a) ? a[0] : a) || undefined;
  const requestIds = [pedidos, pedido]
    .flat()
    .flatMap((value) => (value ?? "").split(","))
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <TransferContent destinationId={destinationId} requestIds={requestIds} free={Boolean(libre)} />
      </Suspense>
    </div>
  );
}

