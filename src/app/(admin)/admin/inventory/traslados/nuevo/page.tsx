import { ArrowLeftIcon, WarehouseIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { loadTransferFormData } from "@/components/admin/inventory/form-data";
import { TransferForm } from "@/components/admin/inventory/transfer-form";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/layout/page-skeleton";

async function NewTransferContent({ destinationId }: { destinationId?: number }) {
  const { products: available, destinations } = await loadTransferFormData();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Trasladar a un punto de venta"
        description="Lleva mercadería de Almacén-Home al quiosco (desde ese momento se vende en caja) o a una máquina expendedora."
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
        <TransferForm
          products={available}
          destinations={destinations}
          initialDestinationId={destinationId}
          doneHref="/admin/inventory/traslados"
        />
      )}
    </div>
  );
}

export default async function NewTransferPage({
  searchParams,
}: PageProps<"/admin/inventory/traslados/nuevo">) {
  const { a } = await searchParams;
  const destinationId = Number(Array.isArray(a) ? a[0] : a) || undefined;
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NewTransferContent destinationId={destinationId} />
    </Suspense>
  );
}
