"use client";

import { AlertTriangleIcon, RotateCcwIcon, SaveIcon, SearchIcon, UndoIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateStockLevels } from "@/actions/products";
import { InfoHint } from "@/components/info-hint";
import { StockLegend } from "@/components/stock-legend";
import { StockBadge } from "@/components/stock-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { TableCell, TableRow } from "@/components/ui/table";
import {
  effectiveCriticalStock,
  effectiveMinStock,
  isAlert,
  STOCK_STATE_LABELS,
  type StockState,
  stockState,
  worstState,
} from "@/domain/services/stock-alert";
import { usePagination } from "@/hooks/use-pagination";
import { cn } from "@/lib/utils";
import { DataTable, ID_COLUMN, IdCell } from "../data-table";
import { DataTablePagination } from "../data-table-pagination";
import { safeAction } from "@/lib/safe-action";

export type StockLevelsRow = {
  productId: number;
  productName: string;
  categoryId: number;
  categoryName: string;
  trackStock: boolean;
  // Null where the place doesn't exist yet.
  storeUnits: number | null;
  warehouseUnits: number | null;
  // What the product sets (null = follow the category) and the category's.
  minStockOverride: number | null;
  criticalStockOverride: number | null;
  categoryMinStock: number;
  categoryCriticalStock: number | null;
};

// What the admin typed: "" = follow the category.
type Draft = { min: string; critical: string };

const PAGE_SIZE = 20;
const ALL = "all";

const toText = (value: number | null) => (value === null ? "" : String(value));
const toLevel = (text: string) => (text.trim() === "" ? null : Number(text));
const isLevel = (text: string) =>
  text.trim() === "" || (/^\d+$/.test(text.trim()) && Number(text) <= 9999);

// The row as it would be saved: effective levels, the traffic light at each
// place, and what is wrong with it, if anything.
function evaluate(row: StockLevelsRow, draft: Draft) {
  const ownMin = toLevel(draft.min);
  const ownCritical = toLevel(draft.critical);
  const min = effectiveMinStock(ownMin, row.categoryMinStock);
  const critical = effectiveCriticalStock(ownCritical, row.categoryCriticalStock, min);
  const error = !isLevel(draft.min) || !isLevel(draft.critical)
    ? "Usa números enteros de 0 a 9999"
    : ownCritical !== null && ownCritical >= min
      ? `El crítico debe ser menor al mínimo (${min})`
      : null;
  const at = (units: number | null): StockState | null =>
    row.trackStock && units !== null ? stockState(units, min, critical) : null;
  const store = at(row.storeUnits);
  const warehouse = at(row.warehouseUnits);
  const worst = store || warehouse ? worstState(store ?? "ok", warehouse ?? "ok") : null;
  return { min, critical, error, store, warehouse, worst };
}

// "Niveles de stock": each product's minimum (yellow) and critical level
// (orange), edited in place and saved together.
export function StockLevelsTable({
  rows,
  categories,
}: {
  rows: StockLevelsRow[];
  categories: { id: number; name: string }[];
}) {
  const [drafts, setDrafts] = useState<Map<number, Draft>>(new Map());
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState(ALL);
  const [alertOnly, setAlertOnly] = useState(false);
  const [isPending, startTransition] = useTransition();

  const saved = (row: StockLevelsRow): Draft => ({
    min: toText(row.minStockOverride),
    critical: toText(row.criticalStockOverride),
  });
  const draftOf = (row: StockLevelsRow) => drafts.get(row.productId) ?? saved(row);
  const changed = rows.filter((row) => {
    const draft = drafts.get(row.productId);
    if (!draft) return false;
    const original = saved(row);
    return draft.min.trim() !== original.min || draft.critical.trim() !== original.critical;
  });
  const invalid = changed.filter((row) => evaluate(row, draftOf(row)).error !== null);

  const needle = query.trim().toLowerCase();
  const visible = rows.filter((row) => {
    if (categoryId !== ALL && String(row.categoryId) !== categoryId) return false;
    if (needle && !row.productName.toLowerCase().includes(needle) && !row.categoryName.toLowerCase().includes(needle)) {
      return false;
    }
    if (alertOnly) {
      const worst = evaluate(row, draftOf(row)).worst;
      return worst !== null && isAlert(worst);
    }
    return true;
  });
  const pagination = usePagination(visible, PAGE_SIZE);

  function setDraft(row: StockLevelsRow, patch: Partial<Draft>) {
    setDrafts((current) => {
      const next = new Map(current);
      next.set(row.productId, { ...draftOf(row), ...patch });
      return next;
    });
  }

  function discard() {
    setDrafts(new Map());
  }

  function save() {
    if (invalid.length > 0) {
      toast.error(`Revisa ${invalid.length === 1 ? "1 producto" : `${invalid.length} productos`} en rojo`);
      return;
    }
    const input = changed.map((row) => {
      const draft = draftOf(row);
      return { productId: row.productId, minStock: draft.min.trim(), criticalStock: draft.critical.trim() };
    });
    startTransition(async () => {
      const result = await safeAction(() => updateStockLevels(input));
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        input.length === 1 ? "Se guardaron los niveles de 1 producto" : `Se guardaron los niveles de ${input.length} productos`,
      );
      discard();
    });
  }

  const columns = [
    ID_COLUMN,
    { label: "Producto" },
    { label: "Corpac-Hco", className: "text-right" },
    { label: "Almacén-Home", className: "text-right" },
    { label: "Estado" },
    {
      label: "Mínimo",
      hint: (
        <InfoHint title="Stock mínimo" label="Qué es el stock mínimo">
          <p>Con esta cantidad o menos el producto se pinta amarillo (bajo). Vacío = el de su categoría.</p>
        </InfoHint>
      ),
    },
    {
      label: "Crítico",
      hint: (
        <InfoHint title="Stock crítico" label="Qué es el stock crítico">
          <p>
            Con esta cantidad o menos se pinta naranja (por acabarse). Debe ser menor al mínimo. Vacío
            = el de su categoría, o la mitad del mínimo.
          </p>
        </InfoHint>
      ),
    },
    { label: "", className: "w-10" },
  ];

  return (
    <div className="flex flex-col gap-3 pb-20">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-sm">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar producto o categoría"
            aria-label="Buscar producto o categoría"
            className="pl-8"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              pagination.setPage(1);
            }}
          />
        </div>
        <SearchableSelect
          label="Categoría"
          value={categoryId === ALL ? null : categoryId}
          onValueChange={(next) => {
            setCategoryId(next ?? ALL);
            pagination.setPage(1);
          }}
          placeholder="Todas las categorías"
          searchPlaceholder="Buscar categoría…"
          emptyText="Ninguna categoría coincide"
          clearable
          clearLabel="Ver todas las categorías"
          options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
          className="sm:w-56"
        />
        <button
          type="button"
          aria-pressed={alertOnly}
          onClick={() => {
            setAlertOnly((v) => !v);
            pagination.setPage(1);
          }}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium ring-1 ring-inset transition-colors",
            alertOnly
              ? "bg-yellow-200 text-yellow-900 ring-yellow-300 dark:bg-yellow-400/30 dark:text-yellow-100"
              : "bg-yellow-50 text-yellow-800 ring-yellow-200 hover:bg-yellow-100 dark:bg-yellow-400/10 dark:text-yellow-200",
          )}
        >
          <AlertTriangleIcon className="size-4" aria-hidden />
          Solo en alerta
        </button>
        <StockLegend />
      </div>

      <DataTable
        columns={columns}
        isEmpty={visible.length === 0}
        emptyMessage="No hay productos en esta vista."
        footer={
          <DataTablePagination {...pagination} onPageChange={pagination.setPage} itemLabel="productos" />
        }
      >
        {pagination.rows.map((row) => {
          const draft = draftOf(row);
          const result = evaluate(row, draft);
          const isDirty = changed.includes(row);
          const followsCategory = draft.min.trim() === "" && draft.critical.trim() === "";
          return (
            <TableRow key={row.productId} className={cn(isDirty && "bg-sky-50/60 dark:bg-sky-400/5")}>
              <IdCell id={row.productId} />
              <TableCell className="max-w-64">
                <div className="truncate font-medium">{row.productName}</div>
                <div className="truncate text-xs text-muted-foreground">{row.categoryName}</div>
              </TableCell>
              <UnitsCell units={row.trackStock ? row.storeUnits : null} state={result.store} />
              <UnitsCell units={row.trackStock ? row.warehouseUnits : null} state={result.warehouse} />
              <TableCell>
                {result.worst ? (
                  <StockBadge state={result.worst} units={0} label={STOCK_STATE_LABELS[result.worst]} />
                ) : (
                  <span className="text-xs text-muted-foreground">Sin conteo</span>
                )}
              </TableCell>
              <TableCell>
                <LevelInput
                  label={`Mínimo de ${row.productName}`}
                  value={draft.min}
                  placeholder={`Cat.: ${row.categoryMinStock}`}
                  invalid={!isLevel(draft.min)}
                  onChange={(min) => setDraft(row, { min })}
                />
              </TableCell>
              <TableCell>
                <LevelInput
                  label={`Crítico de ${row.productName}`}
                  value={draft.critical}
                  placeholder={
                    row.categoryCriticalStock === null
                      ? `Auto: ${effectiveCriticalStock(null, null, result.min)}`
                      : `Cat.: ${effectiveCriticalStock(null, row.categoryCriticalStock, result.min)}`
                  }
                  invalid={result.error !== null}
                  onChange={(critical) => setDraft(row, { critical })}
                />
                {result.error && <p className="mt-1 max-w-40 text-xs text-destructive">{result.error}</p>}
              </TableCell>
              <TableCell>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={followsCategory}
                  title="Usar los niveles de la categoría"
                  aria-label={`Usar los niveles de la categoría en ${row.productName}`}
                  onClick={() => setDraft(row, { min: "", critical: "" })}
                >
                  <RotateCcwIcon />
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </DataTable>

      {changed.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(var(--tab-bar-h)+1rem)] z-30 flex justify-center px-4">
          <div className="flex items-center gap-3 rounded-full border bg-background/95 py-2 pr-2 pl-4 shadow-lg backdrop-blur">
            <span className="text-sm">
              {changed.length === 1 ? "1 cambio sin guardar" : `${changed.length} cambios sin guardar`}
              {invalid.length > 0 && <span className="text-destructive"> · {invalid.length} con error</span>}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={discard} disabled={isPending}>
              <UndoIcon data-icon="inline-start" />
              Descartar
            </Button>
            <Button type="button" size="sm" onClick={save} disabled={isPending || invalid.length > 0}>
              <SaveIcon data-icon="inline-start" />
              {isPending ? "Guardando…" : "Guardar"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function UnitsCell({ units, state }: { units: number | null; state: StockState | null }) {
  if (units === null) {
    return <TableCell className="text-right text-muted-foreground">—</TableCell>;
  }
  return (
    <TableCell className="text-right">
      {state ? (
        <StockBadge state={state} units={units} label={String(units)} />
      ) : (
        <span className="tabular-nums">{units}</span>
      )}
    </TableCell>
  );
}

function LevelInput({
  label,
  value,
  placeholder,
  invalid,
  onChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  invalid: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Input
      type="number"
      inputMode="numeric"
      min={0}
      max={9999}
      step={1}
      aria-label={label}
      aria-invalid={invalid || undefined}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="h-8 w-24 tabular-nums"
    />
  );
}
