"use client";

import { AlertTriangleIcon, ClipboardListIcon, HistoryIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { createDialogHandle } from "@/components/ui/dialog";
import { DropdownMenuItem, DropdownMenuLinkItem } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { TableCell, TableRow } from "@/components/ui/table";
import { usePagination } from "@/hooks/use-pagination";
import type { StockLot } from "@/domain/entities/inventory";
import { cn } from "@/lib/utils";
import { STOCK_TONE, StockBadge } from "@/components/stock-state";
import {
  isAlert,
  STOCK_STATE_LABELS,
  type StockState,
  stockState,
  worstState,
} from "@/domain/services/stock-alert";
import { DataTable, ID_COLUMN, IdCell } from "../data-table";
import { DataTablePagination } from "../data-table-pagination";
import { RowActions } from "../row-actions";
import { type LocationOption, StockCountDialog } from "./stock-count-dialog";
import { LowCountHelp } from "@/components/stock-legend";

export type InventoryRow = {
  productId: number;
  productName: string;
  categoryName: string;
  isActive: boolean;
  trackStock: boolean;
  // Keyed by location id.
  byLocation: Record<number, number>;
  total: number;
  tracksExpiry: boolean;
  // Effective levels: "bajo" at the minimum, "por acabarse" at the critical.
  minStock: number;
  criticalStock: number;
  lots: StockLot[];
  // Units left the Almacén on their way to the kiosk, not yet received.
  inTransit?: number;
  // Of the kiosk's units, those on the counter (mostrador); the rest are in
  // its backroom.
  counter?: number;
};

// The Tienda and the Almacén are judged against the minimum; machines aren't
// (yet). Null = not judged.
function cellState(row: InventoryRow, kind: LocationOption["kind"], units: number | undefined): StockState | null {
  if (!row.trackStock || !row.isActive || units === undefined) return null;
  if (kind !== "store" && kind !== "warehouse") return null;
  return stockState(units, row.minStock, row.criticalStock);
}

export function Quantity({ value }: { value: number | undefined }) {
  if (value === undefined) return <span className="text-muted-foreground">—</span>;
  return (
    <span className={cn("tabular-nums", value < 0 && "font-semibold text-destructive")}>
      {value}
    </span>
  );
}

export function InventoryTable({
  rows,
  locations,
  initialLowOnly = false,
}: {
  rows: InventoryRow[];
  locations: LocationOption[];
  // Opened from "Se están acabando" (?estado=por-acabarse).
  initialLowOnly?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [lowOnly, setLowOnly] = useState(initialLowOnly);
  const needle = query.trim().toLowerCase();
  // The worst of the Tienda and the Almacén, and what to do about it.
  const statusOf = (row: InventoryRow) => {
    const states = locations.map((l) => ({
      kind: l.kind,
      state: cellState(row, l.kind, row.byLocation[l.id] ?? 0),
    }));
    const store = states.find((s) => s.kind === "store")?.state ?? "ok";
    const warehouse = states.find((s) => s.kind === "warehouse")?.state ?? "ok";
    return { worst: worstState(store ?? "ok", warehouse ?? "ok"), store, warehouse };
  };
  const lowCount = rows.filter((r) => isAlert(statusOf(r).worst)).length;
  const visible = rows.filter(
    (r) =>
      (!needle ||
        r.productName.toLowerCase().includes(needle) ||
        r.categoryName.toLowerCase().includes(needle)) &&
      (!lowOnly || isAlert(statusOf(r).worst)),
  );
  const pagination = usePagination(visible);

  const columns = [
    ID_COLUMN,
    { label: "Producto" },
    ...locations.map((l) => ({ label: l.name, className: "text-right" })),
    { label: "Total", className: "text-right" },
    { label: "Estado" },
    { label: "Control" },
    { label: "Acciones", className: "text-right" },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar producto o categoría"
            className="pl-8"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              pagination.setPage(1);
            }}
          />
        </div>
        <button
          type="button"
          aria-pressed={lowOnly}
          disabled={lowCount === 0 && !lowOnly}
          onClick={() => {
            setLowOnly((v) => !v);
            pagination.setPage(1);
          }}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium ring-1 ring-inset transition-colors disabled:opacity-50",
            lowOnly
              ? "bg-yellow-200 text-yellow-900 ring-yellow-300 dark:bg-yellow-400/30 dark:text-yellow-100"
              : "bg-yellow-50 text-yellow-800 ring-yellow-200 hover:bg-yellow-100 dark:bg-yellow-400/10 dark:text-yellow-200",
          )}
        >
          <AlertTriangleIcon className="size-4" aria-hidden />
          Por acabarse ({lowCount})
        </button>
        <LowCountHelp />
      </div>
      <DataTable
        columns={columns}
        isEmpty={visible.length === 0}
        emptyMessage="No hay productos en esta vista."
        footer={
          <DataTablePagination
            {...pagination}
            onPageChange={pagination.setPage}
            itemLabel="productos"
          />
        }
      >
        {pagination.rows.map((row) => (
          <TableRow key={row.productId} className={cn(!row.isActive && "opacity-60")}>
            <IdCell id={row.productId} />
            <TableCell className="max-w-72">
              <div className="truncate font-medium">{row.productName}</div>
              <div className="truncate text-xs text-muted-foreground">
                {row.categoryName}
                {!row.isActive && " · inactivo"}
              </div>
            </TableCell>
            {locations.map((l) => {
              const units = row.trackStock ? (row.byLocation[l.id] ?? 0) : undefined;
              const state = cellState(row, l.kind, units);
              return (
                <TableCell
                  key={l.id}
                  className={cn("text-right", state && STOCK_TONE[state].cell)}
                  title={state ? `${STOCK_STATE_LABELS[state]} · mínimo ${row.minStock} · crítico ${row.criticalStock}` : undefined}
                >
                  <span className={cn(state && STOCK_TONE[state].text)}>
                    <Quantity value={row.trackStock ? row.byLocation[l.id] : undefined} />
                  </span>
                  {l.kind === "store" && row.trackStock && (row.byLocation[l.id] ?? 0) > 0 && (
                    <span
                      className="block text-xs whitespace-nowrap text-muted-foreground"
                      title="La caja vende solo lo del mostrador; lo demás espera en el depósito de la tienda"
                    >
                      {row.counter ?? 0} mostrador · {Math.max(row.byLocation[l.id] ?? 0, 0) - (row.counter ?? 0)} depósito
                    </span>
                  )}
                  {l.kind === "store" && (row.inTransit ?? 0) > 0 && (
                    <span
                      className="block text-xs whitespace-nowrap text-sky-700 dark:text-sky-400"
                      title="Salieron de Almacén-Home; se suman cuando la caja confirma que llegaron"
                    >
                      🚚 +{row.inTransit} en camino
                    </span>
                  )}
                </TableCell>
              );
            })}
            <TableCell className="text-right font-medium">
              <Quantity value={row.trackStock ? row.total : undefined} />
            </TableCell>
            <TableCell>
              <StatusCell status={statusOf(row)} row={row} />
            </TableCell>
            <TableCell>
              {row.trackStock ? (
                <Badge
                  variant="outline"
                  className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                >
                  Controlado
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">
                  Sin conteo inicial
                </Badge>
              )}
              {row.trackStock && row.tracksExpiry && row.lots.length === 0 && (
                <div className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                  Falta registrar fechas
                </div>
              )}
            </TableCell>
            <TableCell>
              <InventoryActions row={row} locations={locations} />
            </TableCell>
          </TableRow>
        ))}
      </DataTable>
    </div>
  );
}

// "Crítico · Trasladar" / "Bajo · Pedir": the worst state and what to do.
function StatusCell({
  status,
  row,
}: {
  status: { worst: StockState; store: StockState | null; warehouse: StockState | null };
  row: InventoryRow;
}) {
  if (!row.trackStock) return <span className="text-muted-foreground">—</span>;
  const levels = `mín. ${row.minStock} · crít. ${row.criticalStock}`;
  if (status.worst === "ok") {
    return (
      <div className="flex flex-col items-start gap-1">
        <StockBadge state="ok" units={0} label={STOCK_STATE_LABELS.ok} />
        <span className="text-xs text-muted-foreground">{levels}</span>
      </div>
    );
  }
  const actions = [
    status.store && isAlert(status.store) ? "Trasladar a Corpac-Hco" : null,
    status.warehouse && isAlert(status.warehouse) ? "Pedir al proveedor" : null,
  ].filter(Boolean);
  return (
    <div className="flex flex-col items-start gap-1">
      <StockBadge state={status.worst} units={0} label={STOCK_STATE_LABELS[status.worst]} />
      <span className="text-xs text-muted-foreground">
        {actions.join(" · ")} · {levels}
      </span>
    </div>
  );
}

function InventoryActions({
  row,
  locations,
}: {
  row: InventoryRow;
  locations: LocationOption[];
}) {
  const [countDialog] = useState(createDialogHandle);
  return (
    <>
      <RowActions label={row.productName}>
        <DropdownMenuItem onClick={() => countDialog.open(null)}>
          <ClipboardListIcon />
          Contar
        </DropdownMenuItem>
        <DropdownMenuLinkItem render={<Link href={`/admin/inventory/${row.productId}`} />}>
          <HistoryIcon />
          Ver kardex
        </DropdownMenuLinkItem>
      </RowActions>
      <StockCountDialog
        productId={row.productId}
        productName={row.productName}
        byLocation={row.byLocation}
        locations={locations}
        tracksExpiry={row.tracksExpiry}
        lots={row.lots}
        handle={countDialog}
      />
    </>
  );
}
