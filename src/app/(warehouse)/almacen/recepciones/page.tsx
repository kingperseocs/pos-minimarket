import { TruckIcon } from "lucide-react";
import { Suspense } from "react";
import { listReceiptsUseCase } from "@/application/use-cases/inventory/receive-goods";
import { InvoicePhotoAttachButton } from "@/components/admin/inventory/invoice-photo-attach";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { STORE_TIME_ZONE, storeDateKey } from "@/domain/value-objects/store-time";
import { receivingRepository } from "@/infrastructure/repositories";

const timeFormat = new Intl.DateTimeFormat("es-PE", {
  timeStyle: "short",
  timeZone: STORE_TIME_ZONE,
});

// Today's receptions and whether the admin already registered their
// invoice. No amounts: the Almacén doesn't handle money.
async function TodayReceptions() {
  const today = storeDateKey(new Date());
  const receipts = (await listReceiptsUseCase(receivingRepository)).filter(
    (r) => storeDateKey(r.receivedAt) === today,
  );
  if (receipts.length === 0) {
    return (
      <EmptyState
        icon={TruckIcon}
        title="Hoy no llegó mercadería"
        description="Cuando recibas a un proveedor, aparecerá aquí."
      />
    );
  }
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {receipts.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
          <span className="tabular-nums text-muted-foreground">{timeFormat.format(r.receivedAt)}</span>
          <span className="font-medium">{r.supplierName ?? "Sin proveedor"}</span>
          <span className="text-muted-foreground">
            {r.lines.length} {r.lines.length === 1 ? "producto" : "productos"} ·{" "}
            {r.lines.reduce((sum, line) => sum + line.receivedUnits, 0)} und
          </span>
          <span className="ml-auto flex flex-wrap items-center gap-2">
            {/* The invoice may come after the goods: its photo goes here. */}
            {r.invoiceStatus === "pending" && (
              <InvoicePhotoAttachButton
                receiptId={r.id}
                supplierName={r.supplierName ?? "el proveedor"}
                photoUrl={r.invoicePhotoUrl}
              />
            )}
            <Badge
              variant="outline"
              className={
                r.invoiceStatus === "pending"
                  ? "border-sky-500/40 text-sky-700 dark:text-sky-400"
                  : "text-emerald-700 dark:text-emerald-400"
              }
            >
              {r.invoiceStatus === "pending"
                ? r.invoicePhotoUrl
                  ? "Esperando factura · con foto"
                  : "Esperando factura"
                : "Factura registrada"}
            </Badge>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function WarehouseReceptionsPage() {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-heading text-xl font-semibold">Recepciones de hoy</h1>
        <p className="text-sm text-muted-foreground">
          Lo que llegó hoy y si el administrador ya registró su factura.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
        <TodayReceptions />
      </Suspense>
    </div>
  );
}
