import { ArrowLeftIcon, WarehouseIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { getRestockSuggestionsUseCase } from "@/application/use-cases/inventory/transfer-requests";
import { loadTransferFormData } from "@/components/admin/inventory/form-data";
import { RestockRequestForm } from "@/components/admin/inventory/restock-request-form";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/empty-state";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Button } from "@/components/ui/button";
import { inventoryRepository, receivingRepository } from "@/infrastructure/repositories";

async function RequestContent({ destinationId }: { destinationId?: number }) {
  const { products, destinations } = await loadTransferFormData();
  // The chosen point (?a=id), else the kiosk.
  const destination =
    destinations.find((d) => d.id === destinationId) ??
    destinations.find((d) => d.kind === "store") ??
    destinations[0] ??
    null;
  const restock = destination
    ? await getRestockSuggestionsUseCase(
        { inventory: inventoryRepository, receiving: receivingRepository },
        destination.id,
      )
    : { items: [] };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pedir a Almacén-Home"
        description="Lo que se está acabando ya viene en la lista con la cantidad sugerida. Ajusta cuánto y en qué (unidades, paquetes o cajas) y envíalo: el almacenero lo prepara y lo despacha."
        action={
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/admin/inventory/traslados" />}
          >
            <ArrowLeftIcon data-icon="inline-start" />
            Traslados
          </Button>
        }
      />
      {products.length === 0 ? (
        <EmptyState
          icon={WarehouseIcon}
          title="Almacén-Home está vacío"
          description="No hay nada que pedirle al almacenero: primero ingresa mercadería del proveedor."
          action={
            <Button nativeButton={false} render={<Link href="/admin/inventory/ingresos/nuevo" />}>
              Ingresar mercadería
            </Button>
          }
        />
      ) : (
        <RestockRequestForm
          key={destination?.id ?? "none"}
          products={products}
          destinations={destinations}
          destinationId={destination?.id ?? null}
          items={restock.items}
        />
      )}
    </div>
  );
}

export default async function TransferRequestPage({
  searchParams,
}: PageProps<"/admin/inventory/traslados/pedido">) {
  const { a } = await searchParams;
  const destinationId = Number(Array.isArray(a) ? a[0] : a) || undefined;
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequestContent destinationId={destinationId} />
    </Suspense>
  );
}
