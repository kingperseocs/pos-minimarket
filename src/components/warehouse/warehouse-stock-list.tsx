"use client";

import { displayLocationName } from "@/domain/services/location-display";
import { AlertTriangleIcon, PackageOpenIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import { DataTablePagination } from "@/components/admin/data-table-pagination";
import { EmptyState } from "@/components/empty-state";
import { LowCountHelp, StockLegend } from "@/components/stock-legend";
import { STOCK_TONE, StockBadge } from "@/components/stock-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { isAlert, stockState } from "@/domain/services/stock-alert";
import { usePagination } from "@/hooks/use-pagination";
import { cn } from "@/lib/utils";

type Row = {
  productId: number;
  productName: string;
  categoryName: string;
  byLocation: Record<number, number>;
  minStock: number;
  criticalStock: number;
};

const PAGE_SIZE = 15;

// How much of each product is in the Almacén and in the Tienda, coloured when
// it is running out. Units only: no prices or costs on the warehouse screens.
export function WarehouseStockList({
  locations,
  stock,
}: {
  locations: { id: number; name: string }[];
  stock: Row[];
}) {
  const [query, setQuery] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const needle = query.trim().toLowerCase();

  const isLow = (row: Row) =>
    locations.some((l) => isAlert(stockState(row.byLocation[l.id] ?? 0, row.minStock, row.criticalStock)));
  const lowCount = stock.filter(isLow).length;
  const visible = stock.filter(
    (s) =>
      (!lowOnly || isLow(s)) &&
      (!needle ||
        s.productName.toLowerCase().includes(needle) ||
        s.categoryName.toLowerCase().includes(needle)),
  );
  const pagination = usePagination(visible, PAGE_SIZE);

  if (stock.length === 0) {
    return (
      <EmptyState
        icon={PackageOpenIcon}
        title="Aún no hay productos"
        description="El administrador debe registrar los productos antes de ingresar mercadería."
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-1">
          Stock
          <StockLegend />
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1">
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
        {visible.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No hay productos en esta vista.
          </p>
        ) : (
          <ul className="divide-y">
            {pagination.rows.map((row) => (
              <li key={row.productId} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate font-medium">{row.productName}</div>
                  <div className="text-xs text-muted-foreground">{row.categoryName}</div>
                </div>
                <div className="flex shrink-0 gap-2 text-right">
                  {locations.map((location) => {
                    const units = row.byLocation[location.id] ?? 0;
                    const state = stockState(units, row.minStock, row.criticalStock);
                    return (
                      <div
                        key={location.id}
                        className={cn(
                          "flex min-w-16 flex-col items-end rounded-md px-2 py-1 leading-tight",
                          STOCK_TONE[state].cell,
                        )}
                      >
                        <span className="text-xs text-muted-foreground">{displayLocationName(location.name)}</span>
                        <StockBadge
                          state={state}
                          units={units}
                          label={`${units} und`}
                          variant="flat"
                          className="mt-0.5"
                        />
                      </div>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        )}
        <DataTablePagination
          {...pagination}
          onPageChange={pagination.setPage}
          itemLabel="productos"
        />
      </CardContent>
    </Card>
  );
}
