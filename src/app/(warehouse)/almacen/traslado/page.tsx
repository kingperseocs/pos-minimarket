import { WarehouseIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { loadTransferFormData } from "@/components/admin/inventory/form-data";
import { TransferForm } from "@/components/admin/inventory/transfer-form";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

async function TransferContent({ destinationId }: { destinationId?: number }) {
  const { products, destinations } = await loadTransferFormData();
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
    <TransferForm
      products={products}
      destinations={destinations}
      initialDestinationId={destinationId}
      doneHref="/almacen"
    />
  );
}

export default async function WarehouseTransferPage({
  searchParams,
}: PageProps<"/almacen/traslado">) {
  const { a } = await searchParams;
  const destinationId = Number(Array.isArray(a) ? a[0] : a) || undefined;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <h1 className="font-heading text-xl font-semibold">Trasladar a un punto</h1>
      </div>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <TransferContent destinationId={destinationId} />
      </Suspense>
    </div>
  );
}
