"use client";

import { TransferLinesDialog } from "@/components/admin/inventory/transfer-lines-dialog";
import { DataTable } from "@/components/admin/data-table";
import { DataTablePagination } from "@/components/admin/data-table-pagination";
import { Badge } from "@/components/ui/badge";
import { TableCell, TableRow } from "@/components/ui/table";
import { TRANSFER_STATUS_LABELS, type StockTransfer } from "@/domain/entities/receiving";
import { displayLocationName } from "@/domain/services/location-display";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";
import { usePagination } from "@/hooks/use-pagination";
import { cn } from "@/lib/utils";
import { requestIdsText } from "@/domain/services/transfer-request";

const dateTimeFormat = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: STORE_TIME_ZONE,
});

const COLUMNS = [
  { label: "N.º" },
  { label: "Fecha" },
  { label: "Productos" },
  { label: "Estado" },
  { label: "Revisó" },
  { label: "", className: "text-right" },
];

// The kiosk's received transfers, 10 per page: when, how much, how it went
// and who checked it; "Ver detalle" shows every line.
export function ReceivedTransfersTable({ transfers }: { transfers: StockTransfer[] }) {
  const pagination = usePagination(transfers);
  return (
    <div className="flex flex-col gap-3">
      <DataTable columns={COLUMNS} isEmpty={transfers.length === 0} emptyMessage="Aún no hay traslados recibidos.">
        {pagination.rows.map((t) => {
          const units = t.lines.reduce((sum, l) => sum + l.units, 0);
          const short = t.status === "received_with_shortage";
          const when = t.receivedAt ?? t.createdAt;
          return (
            <TableRow key={t.id}>
              <TableCell className="font-semibold tabular-nums">#{t.id}</TableCell>
              <TableCell className="text-muted-foreground tabular-nums">
                {dateTimeFormat.format(new Date(when))}
              </TableCell>
              <TableCell className="text-sm">
                <strong className="tabular-nums">{t.lines.length}</strong>{" "}
                {t.lines.length === 1 ? "producto" : "productos"} ·{" "}
                <strong className="tabular-nums">{units}</strong> unds
                {t.requestIds.length > 0 && (
                  <span className="block text-xs text-muted-foreground">📝 {requestIdsText(t.requestIds)}</span>
                )}
              </TableCell>
              <TableCell>
                <Badge
                  variant="outline"
                  className={cn(
                    short
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
                  )}
                >
                  {short ? "⚠️" : "✅"} {TRANSFER_STATUS_LABELS[t.status]}
                </Badge>
              </TableCell>
              <TableCell className="text-sm">
                {t.receivedByName ?? <span className="text-muted-foreground">Antes del control</span>}
              </TableCell>
              <TableCell className="text-right">
                <TransferLinesDialog
                  transferId={t.id}
                  route={`${displayLocationName(t.fromName)} → ${displayLocationName(t.toName)}`}
                  lines={t.lines}
                  note={t.receiveNote ?? t.note}
                />
              </TableCell>
            </TableRow>
          );
        })}
      </DataTable>
      <DataTablePagination {...pagination} onPageChange={pagination.setPage} itemLabel="traslados" />
    </div>
  );
}
