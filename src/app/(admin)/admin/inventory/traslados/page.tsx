import { displayLocationName } from "@/domain/services/location-display";
import { ArrowRightLeftIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { listPendingTransferRequestsUseCase } from "@/application/use-cases/inventory/transfer-requests";
import { listTransfersUseCase } from "@/application/use-cases/inventory/transfer-stock";
import { loadTransferFormData } from "@/components/admin/inventory/form-data";
import { ResolveTransferShortageDialog } from "@/components/admin/inventory/resolve-transfer-shortage-dialog";
import { TransferLinesDialog } from "@/components/admin/inventory/transfer-lines-dialog";
import { TransferRequestDialog } from "@/components/admin/inventory/transfer-request-dialog";
import { TransferRequestList } from "@/components/admin/inventory/transfer-request-list";
import { DataTable, ID_COLUMN, IdCell } from "@/components/admin/data-table";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { TableCell, TableRow } from "@/components/ui/table";
import {
  TRANSFER_SHORTAGE_REASON_LABELS,
  TRANSFER_SHORTAGE_STATUS_LABELS,
  TRANSFER_STATUS_LABELS,
  type StockTransfer,
  type TransferStatus,
} from "@/domain/entities/receiving";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";
import { receivingRepository } from "@/infrastructure/repositories";

const dateTimeFormat = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: STORE_TIME_ZONE,
});

const COLUMNS = [
  ID_COLUMN,
  { label: "Fecha" },
  { label: "Recorrido" },
  { label: "Productos" },
  { label: "Estado" },
  { label: "Despachó / Recibió" },
];

// 🚚 traveling in sky, ✅ received in green, ⚠️ shortages in red.
const STATUS_TONE: Record<TransferStatus, string> = {
  in_transit: "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  received: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  received_with_shortage: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400",
};
const STATUS_ICON: Record<TransferStatus, string> = {
  in_transit: "🚚",
  received: "✅",
  received_with_shortage: "⚠️",
};

const transferNowButton = (
  <Button
    variant="outline"
    nativeButton={false}
    render={<Link href="/admin/inventory/traslados/nuevo" />}
  >
    <PlusIcon data-icon="inline-start" />
    Trasladar ahora
  </Button>
);

async function TransfersContent({ openRequest }: { openRequest: boolean }) {
  const [transfers, pending, { products, destinations }] = await Promise.all([
    listTransfersUseCase(receivingRepository),
    listPendingTransferRequestsUseCase(receivingRepository),
    loadTransferFormData(),
  ]);
  const newTransferButton = (
    <div className="flex flex-wrap gap-2">
      <TransferRequestDialog
        products={products}
        destinations={destinations}
        defaultOpen={openRequest}
      />
      {transferNowButton}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Traslados a los puntos de venta"
        description="Lo que salió de Almacén-Home hacia el quiosco o las máquinas expendedoras. Lo que va al quiosco queda en camino hasta que la caja confirma lo que llegó."
        action={newTransferButton}
      />
      <TransferRequestList
        requests={pending}
        prepareHref={(id) => `/admin/inventory/traslados/nuevo?pedido=${id}`}
        canCancel
      />
      {transfers.length === 0 ? (
        <EmptyState
          icon={ArrowRightLeftIcon}
          title="Aún no hay traslados"
          description="Cuando lleves mercadería de Almacén-Home a un punto de venta, quedará registrado aquí."
          action={newTransferButton}
        />
      ) : (
        <DataTable columns={COLUMNS} isEmpty={false}>
          {transfers.map((transfer) => (
            <TableRow key={transfer.id}>
              <IdCell id={transfer.id} />
              <TableCell className="text-muted-foreground tabular-nums">
                {dateTimeFormat.format(transfer.createdAt)}
              </TableCell>
              <TableCell className="text-sm">
                {displayLocationName(transfer.fromName)} → {displayLocationName(transfer.toName)}
                <div className="text-xs text-muted-foreground">
                  {transfer.requestId ? `📝 Pedido #${transfer.requestId}` : "Sin pedido"}
                </div>
              </TableCell>
              <TableCell className="max-w-96 text-sm">
                <ProductsSummary transfer={transfer} />
              </TableCell>
              <TableCell>
                <Badge variant="outline" className={STATUS_TONE[transfer.status]}>
                  {STATUS_ICON[transfer.status]} {TRANSFER_STATUS_LABELS[transfer.status]}
                </Badge>
                {transfer.receiveNote && (
                  <p className="mt-1 max-w-48 text-xs text-muted-foreground">
                    📝 {transfer.receiveNote}
                  </p>
                )}
              </TableCell>
              <TableCell className="text-sm">
                <div>{transfer.createdByName ?? "—"}</div>
                <div className="text-xs text-muted-foreground">
                  {transfer.status === "in_transit"
                    ? "Esperando confirmación"
                    : `${transfer.receivedByName ?? "—"}${
                        transfer.receivedAt ? ` · ${dateTimeFormat.format(transfer.receivedAt)}` : ""
                      }`}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </DataTable>
      )}
    </div>
  );
}

export default async function TransfersPage({
  searchParams,
}: PageProps<"/admin/inventory/traslados">) {
  // ?pedir=1 (from the bell) opens "Pedir traslado" right away.
  const { pedir } = await searchParams;
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TransfersContent openRequest={pedir === "1"} />
    </Suspense>
  );
}

// The products of a transfer in two or three lines, whatever its size: how
// many and how much, the first names, the shortages (they need action) and
// "Ver detalle" with every line.
function ProductsSummary({ transfer }: { transfer: StockTransfer }) {
  const units = transfer.lines.reduce((sum, line) => sum + line.units, 0);
  const names = transfer.lines.slice(0, 2).map((line) => line.productName);
  const more = transfer.lines.length - names.length;
  const shortages = transfer.lines.filter(
    (line) => line.receivedUnits !== null && line.receivedUnits < line.units,
  );
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium tabular-nums">
          {transfer.lines.length} {transfer.lines.length === 1 ? "producto" : "productos"} ·{" "}
          {units.toLocaleString("es-PE")} und
        </span>
        <TransferLinesDialog
          transferId={transfer.id}
          route={`${displayLocationName(transfer.fromName)} → ${displayLocationName(transfer.toName)}`}
          lines={transfer.lines}
          note={transfer.note}
        />
      </div>
      <p className="line-clamp-1 text-xs text-muted-foreground" title={transfer.lines.map((l) => l.productName).join(", ")}>
        {names.join(", ")}
        {more > 0 && ` y ${more} más`}
      </p>
      {shortages.map((line) => (
        <div
          key={line.itemId}
          className="flex flex-wrap items-center gap-x-2 text-xs text-rose-700 dark:text-rose-400"
        >
          <span className="line-clamp-1">
            ⚠️ {line.productName}: llegaron {line.receivedUnits} de {line.units}
            {line.shortageReason && ` · ${TRANSFER_SHORTAGE_REASON_LABELS[line.shortageReason].toLowerCase()}`}
            {line.shortageStatus && line.shortageStatus !== "open" &&
              ` · ${TRANSFER_SHORTAGE_STATUS_LABELS[line.shortageStatus]}`}
          </span>
          {line.shortageStatus === "open" && (
            <ResolveTransferShortageDialog
              itemId={line.itemId}
              transferId={transfer.id}
              productName={line.productName}
              missing={line.units - (line.receivedUnits ?? 0)}
            />
          )}
        </div>
      ))}
      {transfer.note && (
        <p className="line-clamp-1 text-xs text-muted-foreground" title={transfer.note}>
          📝 {transfer.note}
        </p>
      )}
    </div>
  );
}
