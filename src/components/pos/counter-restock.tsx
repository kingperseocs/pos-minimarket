"use client";

import { PackageCheckIcon, SearchIcon, StoreIcon, WarehouseIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { moveCounter } from "@/actions/counter";
import { EmptyState } from "@/components/empty-state";
import { QuantityStepper } from "@/components/scanner/quantity-stepper";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { CounterItem } from "@/application/use-cases/inventory/counter-stock";
import { cn } from "@/lib/utils";
import { safeAction } from "@/lib/safe-action";

type MoveResult = Awaited<ReturnType<typeof moveCounter>>;

function report(result: MoveResult, names: Map<number, string>, verb: string): boolean {
  if (!result.ok) {
    toast.error(result.error);
    return false;
  }
  const { moved, failed } = result.data;
  if (moved > 0) toast.success(`${moved} ${moved === 1 ? "producto" : "productos"} ${verb}`);
  for (const f of failed) toast.error(`${names.get(f.productId) ?? "Producto"}: ${f.error}`);
  return failed.length === 0;
}

// "Reponer": everything waiting in the backroom (what arrived from
// Almacén-Home). What is under its counter minimum comes ticked with the
// suggestion; the rest is there to bring out if the cashier wants. Each row
// says how many go out and how many stay. One button moves them all.
export function CounterRestockList({ items, focusId }: { items: CounterItem[]; focusId?: number }) {
  const router = useRouter();
  const [rows, setRows] = useState(
    () =>
      new Map(
        items.map((item) => [
          item.productId,
          {
            on: item.suggested > 0 || item.productId === focusId,
            quantity: String(item.suggested > 0 ? item.suggested : item.backroom),
          },
        ]),
      ),
  );
  const [query, setQuery] = useState("");
  const [isPending, startTransition] = useTransition();
  const names = new Map(items.map((i) => [i.productId, i.productName]));

  // From the till's "Pasar al mostrador": straight to that product.
  useEffect(() => {
    if (focusId) document.getElementById(`counter-row-${focusId}`)?.scrollIntoView({ block: "center" });
  }, [focusId]);

  if (items.length === 0) {
    return (
      <EmptyState
        icon={PackageCheckIcon}
        title="No hay nada en el depósito"
        description="Todo lo que llegó de Almacén-Home ya está en el mostrador."
      />
    );
  }

  const q = query.trim().toLowerCase();
  const visible = items.filter(
    (item) => q === "" || item.productName.toLowerCase().includes(q) || item.barcode?.includes(q),
  );
  const chosen = items.filter((item) => rows.get(item.productId)?.on);
  const invalid = chosen.some((item) => {
    const n = Number(rows.get(item.productId)?.quantity);
    return !Number.isInteger(n) || n < 1 || n > item.backroom;
  });

  function update(productId: number, patch: Partial<{ on: boolean; quantity: string }>) {
    setRows((prev) => new Map(prev).set(productId, { ...prev.get(productId)!, ...patch }));
  }

  function send() {
    startTransition(async () => {
      const result = await safeAction(() => moveCounter({
        lines: chosen.map((item) => ({ productId: item.productId, delta: rows.get(item.productId)!.quantity })),
      }));
      report(result, names, "pasaron al mostrador");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Marca lo que pones en el mostrador y cuántas unidades: lo demás se queda guardado en el depósito.
      </p>
      {items.length > 8 && (
        <div className="relative sm:max-w-sm">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar producto o código…"
            className="pl-9"
            aria-label="Buscar producto"
          />
        </div>
      )}
      {visible.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Ningún producto coincide.</p>
      ) : (
        <Card className="py-0">
          <CardContent className="divide-y px-0">
            {visible.map((item) => {
              const row = rows.get(item.productId)!;
              const n = Number(row.quantity);
              const valid = Number.isInteger(n) && n >= 1 && n <= item.backroom;
              const stays = item.backroom - (row.on && valid ? n : 0);
              const low = item.suggested > 0;
              return (
                <div
                  key={item.productId}
                  id={`counter-row-${item.productId}`}
                  className={cn(
                    "flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center",
                    !row.on && "opacity-70",
                    item.productId === focusId && "bg-primary/5",
                  )}
                >
                  <label className="flex min-w-0 flex-1 items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 size-4 shrink-0 accent-primary"
                      checked={row.on}
                      disabled={isPending}
                      onChange={(e) => update(item.productId, { on: e.target.checked })}
                    />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 font-medium">
                        {item.productName}
                        {low && (
                          <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
                            {item.counter <= 0 ? "Mostrador vacío" : "Bajo el mínimo"}
                          </span>
                        )}
                      </span>
                      <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                        <span>
                          <StoreIcon className="mr-1 inline size-3" aria-hidden />
                          Mostrador: {item.counter} (mín. {item.counterMin})
                        </span>
                        <span>
                          <WarehouseIcon className="mr-1 inline size-3" aria-hidden />
                          En depósito: {item.backroom}
                        </span>
                      </span>
                    </span>
                  </label>
                  {row.on && (
                    <div className="flex items-center gap-3 pl-7 sm:pl-0">
                      <div className="flex flex-col items-center gap-1">
                        <QuantityStepper
                          id={`counter-${item.productId}`}
                          min={1}
                          max={item.backroom}
                          value={row.quantity}
                          onChange={(quantity) => update(item.productId, { quantity })}
                          invalid={!valid}
                          className="w-40"
                        />
                        <span className="text-xs text-muted-foreground">al mostrador</span>
                      </div>
                      <div className="w-24 text-center">
                        <span className="block text-lg font-semibold tabular-nums">{stays}</span>
                        <span className="text-xs text-muted-foreground">queda en depósito</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
      <div className="flex justify-end">
        <Button size="lg" disabled={isPending || chosen.length === 0 || invalid} onClick={send}>
          <StoreIcon data-icon="inline-start" />
          {isPending ? "Pasando..." : `Pasé al mostrador (${chosen.length})`}
        </Button>
      </div>
    </div>
  );
}
