import { ArrowLeftIcon, WarehouseIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { listPendingTransferRequestsUseCase } from "@/application/use-cases/inventory/transfer-requests";
import { loadTransferFormData } from "@/components/admin/inventory/form-data";
import { TransferRequestList } from "@/components/admin/inventory/transfer-request-list";
import { TransferForm } from "@/components/admin/inventory/transfer-form";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { receivingRepository } from "@/infrastructure/repositories";

async function NewTransferContent({
  destinationId,
  requestId,
}: {
  destinationId?: number;
  requestId?: number;
}) {
  const [{ products: available, destinations }, pending] = await Promise.all([
    loadTransferFormData(),
    listPendingTransferRequestsUseCase(receivingRepository),
  ]);
  const request = pending.find((r) => r.id === requestId);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Trasladar a un punto de venta"
        description="Lleva mercadería de Almacén-Home al quiosco (se vende en caja cuando el cajero confirma que llegó) o a una máquina expendedora."
        action={
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/admin/inventory/traslados" />}
          >
            <ArrowLeftIcon data-icon="inline-start" />
            Historial de traslados
          </Button>
        }
      />
      {available.length === 0 ? (
        <EmptyState
          icon={WarehouseIcon}
          title="Almacén-Home está vacío"
          description="Primero ingresa mercadería a Almacén-Home; luego podrás trasladarla a un punto de venta."
          action={
            <Button
              nativeButton={false}
              render={<Link href="/admin/inventory/ingresos/nuevo" />}
            >
              Ingresar mercadería
            </Button>
          }
        />
      ) : (
        <>
          <TransferRequestList
            requests={pending.filter((r) => r.id !== request?.id)}
            prepareHref={(id) => `/admin/inventory/traslados/nuevo?pedido=${id}`}
            canCancel
          />
          <TransferForm
            key={request?.id ?? "free"}
            products={available}
            destinations={destinations}
            initialDestinationId={destinationId}
            doneHref="/admin/inventory/traslados"
            requests={request ? [request] : []}
          />
        </>
      )}
    </div>
  );
}

export default async function NewTransferPage({
  searchParams,
}: PageProps<"/admin/inventory/traslados/nuevo">) {
  const { a, pedido } = await searchParams;
  const destinationId = Number(Array.isArray(a) ? a[0] : a) || undefined;
  const requestId = Number(Array.isArray(pedido) ? pedido[0] : pedido) || undefined;
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewTransferContent destinationId={destinationId} requestId={requestId} />
    </Suspense>
  );
}
