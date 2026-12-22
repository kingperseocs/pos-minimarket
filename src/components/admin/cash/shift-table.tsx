"use client";

import { DataTable, ID_COLUMN, IdCell } from "@/components/admin/data-table";
import { DataTablePagination } from "@/components/admin/data-table-pagination";
import { Badge } from "@/components/ui/badge";
import { TableCell, TableRow } from "@/components/ui/table";
import { CASH_SHIFT_STATUS_LABELS, type CashShift } from "@/domain/entities/cash-shift";
import { salesStillSyncing, shiftDifferences } from "@/domain/services/cash-shift";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";
import { usePagination } from "@/hooks/use-pagination";
import { formatSoles } from "@/lib/money";
import { cn } from "@/lib/utils";
import { Difference, ReviewShiftDialog } from "./review-shift-dialog";

const dateTimeFormat = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: STORE_TIME_ZONE,
});

const COLUMNS = [
  ID_COLUMN,
  { label: "Cajero" },
  { label: "Turno" },
  { label: "Efectivo", className: "text-right" },
  { label: "Yape/Plin", className: "text-right" },
  { label: "Tarjeta", className: "text-right" },
  { label: "Estado" },
  { label: "", className: "text-right" },
];

const STATUS_TONES = {
  open: "text-sky-700 dark:text-sky-400",
  closed: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  reviewed: "text-muted-foreground",
} as const;

// The shifts of the chosen dates, 10 per page.
export function ShiftTable({ shifts }: { shifts: CashShift[] }) {
  const pagination = usePagination(shifts);

  return (
    <DataTable
      columns={COLUMNS}
      isEmpty={false}
      footer={
        <DataTablePagination
          {...pagination}
          onPageChange={pagination.setPage}
          itemLabel="turnos"
        />
      }
    >
      {pagination.rows.map((shift) => {
        const diff = shift.counted ? shiftDifferences(shift.counted, shift.expected) : null;
        return (
          <TableRow key={shift.id}>
            <IdCell id={shift.id} />
            <TableCell className="font-medium">{shift.cashierName}</TableCell>
            <TableCell className="text-sm text-muted-foreground tabular-nums">
              {dateTimeFormat.format(shift.openedAt)}
              <div>
                {shift.closedAt ? `→ ${dateTimeFormat.format(shift.closedAt)}` : "sigue abierta"}
              </div>
            </TableCell>
            <TableCell className="text-right text-sm tabular-nums">
              {shift.counted ? (
                <>
                  <div className="text-muted-foreground">
                    {formatSoles(shift.expected.cash)} / {formatSoles(shift.counted.cash)}
                  </div>
                  <Difference value={diff!.cash} />
                </>
              ) : (
                <span className="text-muted-foreground">
                  inicial {formatSoles(shift.totals.openingCash)}
                </span>
              )}
            </TableCell>
            <TableCell className="text-right text-sm">
              {diff ? <Difference value={diff.yape} /> : "—"}
            </TableCell>
            <TableCell className="text-right text-sm">
              {diff ? <Difference value={diff.card} /> : "—"}
            </TableCell>
            <TableCell>
              <Badge variant="outline" className={cn(STATUS_TONES[shift.status])}>
                {CASH_SHIFT_STATUS_LABELS[shift.status]}
              </Badge>
              {shift.reviewNote && (
                <div className="mt-1 text-xs text-muted-foreground">{shift.reviewNote}</div>
              )}
            </TableCell>
            <TableCell className="text-right">
              {shift.counted && (
                <ReviewShiftDialog
                  shift={{
                    id: shift.id,
                    cashierName: shift.cashierName,
                    totals: shift.totals,
                    expected: shift.expected,
                    counted: shift.counted,
                    movements: shift.movements,
                    closeNote: shift.closeNote,
                    stillSyncing: salesStillSyncing(shift.reportedSales, shift.syncedSales),
                    reviewed: shift.status === "reviewed",
                  }}
                />
              )}
            </TableCell>
          </TableRow>
        );
      })}
    </DataTable>
  );
}
