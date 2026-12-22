import { ArrowRightLeftIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { listTransferHistoryUseCase } from "@/application/use-cases/inventory/transfer-stock";
import { TransferLinesDialog } from "@/components/admin/inventory/transfer-lines-dialog";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TransferHistoryPagination } from "@/components/warehouse/transfer-history-pagination";
import {
  TRANSFER_SHORTAGE_REASON_LABELS,
  TRANSFER_STATUS_LABELS,
  type StockTransfer,
  type TransferStatus,
} from "@/domain/entities/receiving";
import { displayLocationName } from "@/domain/services/location-display";
import { requestIdsText } from "@/domain/services/transfer-request";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";
import { receivingRepository } from "@/infrastructure/repositories";

const dateTimeFormat = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: STORE_TIME_ZONE,
});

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

async function HistoryContent({ page }: { page: number }) {
  const history = await listTransferHistoryUseCase(receivingRepository, page);
  if (history.total === 0) {
    return (
      <EmptyState
        icon={ArrowRightLeftIcon}
        title="Aún no hay traslados"
        description="Cuando lleves mercadería a un punto de venta, quedará registrado aquí."
        action={
          <Button nativeButton={false} render={<Link href="/almacen/traslado" />}>
            Nuevo traslado
          </Button>
        }
      />
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <ul className="divide-y">
        {history.transfers.map((transfer) => (
          <TransferItem key={transfer.id} transfer={transfer} />
        ))}
      </ul>
      <TransferHistoryPagination
        page={history.page}
        pageCount={history.pageCount}
        pageSize={history.pageSize}
        total={history.total}
      />
    </div>
  );
}

// One transfer: where it went, what it carried and how the till found it.
// No amounts: the Almacén doesn't handle money.
function TransferItem({ transfer }: { transfer: StockTransfer }) {
  const units = transfer.lines.reduce((sum, line) => sum + line.units, 0);
  const names = transfer.lines.slice(0, 2).map((line) => line.productName);
  const more = transfer.lines.length - names.length;
  const shortages = transfer.lines.filter(
    (line) => line.receivedUnits !== null && line.receivedUnits < line.units,
  );
  const route = `${displayLocationName(transfer.fromName)} → ${displayLocationName(transfer.toName)}`;
  return (
    <li className="flex flex-col gap-2 px-4 py-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">
            <span className="text-muted-foreground tabular-nums">#{transfer.id}</span> a{" "}
            {displayLocationName(transfer.toName)}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {dateTimeFormat.format(transfer.createdAt)}
            {transfer.createdByName && ` · ${transfer.createdByName}`}
          </p>
        </div>
        <Badge variant="outline" className={`shrink-0 ${STATUS_TONE[transfer.status]}`}>
          {STATUS_ICON[transfer.status]} {TRANSFER_STATUS_LABELS[transfer.status]}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium tabular-nums">
          {transfer.lines.length} {transfer.lines.length === 1 ? "producto" : "productos"} ·{" "}
          {units.toLocaleString("es-PE")} und
        </span>
        <TransferLinesDialog
          transferId={transfer.id}
          route={route}
          lines={transfer.lines}
          note={transfer.note}
        />
      </div>
      <p className="line-clamp-1 text-xs text-muted-foreground">
        {names.join(", ")}
        {more > 0 && ` y ${more} más`}
      </p>

      {shortages.map((line) => (
        <p key={line.itemId} className="text-xs text-rose-700 dark:text-rose-400">
          ⚠️ {line.productName}: llegaron {line.receivedUnits} de {line.units}
          {line.shortageReason && ` · ${TRANSFER_SHORTAGE_REASON_LABELS[line.shortageReason].toLowerCase()}`}
        </p>
      ))}

      <p className="text-xs text-muted-foreground">
        {transfer.requestIds.length > 0 ? `📝 ${requestIdsText(transfer.requestIds)}` : "Sin pedido"}
        {transfer.status === "in_transit"
          ? " · esperando que la caja confirme"
          : transfer.receivedByName &&
            ` · recibió ${transfer.receivedByName}${
              transfer.receivedAt ? ` (${dateTimeFormat.format(transfer.receivedAt)})` : ""
            }`}
      </p>
      {transfer.receiveNote && (
        <p className="text-xs text-muted-foreground">💬 {transfer.receiveNote}</p>
      )}
    </li>
  );
}

export default async function WarehouseTransferHistoryPage({
  searchParams,
}: PageProps<"/almacen/traslado/historial">) {
  const { pagina } = await searchParams;
  const page = Number(Array.isArray(pagina) ? pagina[0] : pagina) || 1;
  return (
    <Suspense key={page} fallback={<Skeleton className="h-96 rounded-xl" />}>
      <HistoryContent page={page} />
    </Suspense>
  );
}
