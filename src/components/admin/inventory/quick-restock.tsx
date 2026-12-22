"use client";

import { ArrowRightIcon, ClipboardListIcon, StoreIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createTransferRequest } from "@/actions/inventory";
import { STOCK_TONE, StockBadge } from "@/components/stock-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TransferRequestPriority } from "@/domain/entities/receiving";
import type { RestockItem } from "@/domain/services/transfer-request";
import { PriorityPicker } from "./priority-picker";
import { cn } from "@/lib/utils";
import { safeAction } from "@/lib/safe-action";

export type RestockData = { storeId: number | null; items: RestockItem[] };

export function blockText(item: RestockItem) {
  switch (item.blocked?.kind) {
    case "no_stock":
      return "Sin stock en Almacén-Home: pídelo al proveedor";
    case "requested":
      return `📝 Ya pedido (#${item.blocked.requestId})`;
    case "in_transit":
      return `🚚 En camino (traslado #${item.blocked.transferId})`;
    default:
      return null;
  }
}

// From the alert straight to the Almacén: what is running out at Corpac-Hco,
// ticked with its suggested quantity, and one button that sends the request
// (the warehouse keeper sees it and Telegram hears it). No form to fill.
export function QuickRestock({
  data,
  max = 30,
  onDone,
}: {
  data: RestockData;
  // How many rows to show (the dashboard shows a few).
  max?: number;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Something sold out: high by default; otherwise medium.
  const [priority, setPriority] = useState<TransferRequestPriority>(() =>
    data.items.some((item) => item.state === "out" && item.blocked === null) ? "high" : "medium",
  );
  const [picked, setPicked] = useState<Record<number, { on: boolean; units: string }>>(() =>
    Object.fromEntries(
      data.items.map((item) => [
        item.productId,
        { on: item.blocked === null, units: String(item.suggested || "") },
      ]),
    ),
  );

  // A product that showed up after a refresh starts ticked, as suggested.
  const rowOf = (item: RestockItem) =>
    picked[item.productId] ?? { on: item.blocked === null, units: String(item.suggested || "") };

  if (data.items.length === 0) return null;
  // Only what can be asked for gets a row; the rest is already handled (or
  // needs the supplier) and is summed up in a line, so it doesn't look like
  // pending work.
  const askable = data.items.filter((item) => item.blocked === null);
  const rows = askable.slice(0, max);
  const groups = waitingGroups(data.items);
  const chosen = data.items.filter((item) => item.blocked === null && rowOf(item).on);
  const invalid = chosen.some((item) => {
    const units = Number(rowOf(item).units);
    return !Number.isInteger(units) || units < 1;
  });

  function update(item: RestockItem, patch: Partial<{ on: boolean; units: string }>) {
    setPicked((all) => ({ ...all, [item.productId]: { ...rowOf(item), ...all[item.productId], ...patch } }));
  }

  function send() {
    if (data.storeId === null) return;
    startTransition(async () => {
      const result = await safeAction(() => createTransferRequest({
        toLocationId: data.storeId,
        priority,
        note: null,
        lines: chosen.map((item) => ({ productId: item.productId, quantity: rowOf(item).units })),
      }));
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Pedido #${result.data.id} enviado a Almacén-Home`, {
        description: "El almacenero ya lo ve en Trasladar y llegó el aviso a Telegram.",
      });
      onDone?.();
      router.refresh();
    });
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <StoreIcon className="size-4 text-primary" aria-hidden />
          Reponer en Corpac-Hco
          {askable.length > 0 && <span className="text-muted-foreground">({askable.length})</span>}
        </h3>
        <Link
          href="/admin/inventory/traslados/pedido"
          onClick={onDone}
          className="flex items-center gap-1 text-xs text-primary hover:underline"
        >
          Pedido completo
          <ArrowRightIcon className="size-3" />
        </Link>
      </div>
      {groups.length > 0 && (
        <ul className="flex flex-col gap-1">
          {groups.map((group) => (
            <li
              key={group.key}
              title={group.names.join(", ")}
              className="rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground"
            >
              {group.text}
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
      <ul className="flex flex-col gap-1.5">
        {rows.map((item) => {
          const row = rowOf(item);
          const block = blockText(item);
          const id = `restock-${item.productId}`;
          return (
            <li
              key={item.productId}
              className={cn(
                "flex items-center gap-2 rounded-lg border p-2",
                STOCK_TONE[item.state].cell,
                item.blocked && "opacity-75",
              )}
            >
              <input
                id={id}
                type="checkbox"
                className="size-4 shrink-0 accent-primary"
                checked={item.blocked === null && row.on}
                disabled={item.blocked !== null || isPending}
                onChange={(e) => update(item, { on: e.target.checked })}
                aria-label={`Pedir ${item.productName}`}
              />
              <label htmlFor={id} className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{item.productName}</span>
                <span className="block text-xs text-muted-foreground">
                  {block ?? `En Almacén-Home hay ${item.available} · mínimo ${item.minStock}`}
                </span>
              </label>
              <StockBadge state={item.state} units={Math.max(item.units, 0)} className="shrink-0" />
              {item.blocked === null && (
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={item.available}
                  value={row.units}
                  onChange={(e) => {
                    const typed = e.target.value;
                    update(item, {
                      units: Number(typed) > item.available ? String(item.available) : typed,
                      on: true,
                    });
                  }}
                  disabled={isPending}
                  aria-label={`Unidades de ${item.productName} a pedir`}
                  className="h-8 w-16 shrink-0 text-right tabular-nums"
                />
              )}
            </li>
          );
        })}
        {askable.length > max && (
          <li className="text-center text-xs text-muted-foreground">
            y {askable.length - max} más en el pedido completo…
          </li>
        )}
      </ul>
      )}
      {askable.length > 0 && (
        <>
          {chosen.length > 0 && <PriorityPicker value={priority} onChange={setPriority} compact />}
          <Button
            onClick={send}
            disabled={isPending || chosen.length === 0 || invalid || data.storeId === null}
            className="self-stretch"
          >
            <ClipboardListIcon data-icon="inline-start" />
            {isPending
              ? "Enviando..."
              : chosen.length === 0
                ? "Marca qué pedir"
                : `Pedir a Almacén-Home (${chosen.length})`}
          </Button>
        </>
      )}
    </section>
  );
}

const productsText = (n: number) => `${n} ${n === 1 ? "producto" : "productos"}`;

// "🚚 4 productos ya van en camino (traslado #7): falta que la caja confirme
// que llegaron." — one line per transfer, request, or "needs the supplier".
export function waitingGroups(items: RestockItem[]) {
  const groups = new Map<string, { key: string; text: string; names: string[] }>();
  for (const item of items) {
    const block = item.blocked;
    if (!block) continue;
    const key =
      block.kind === "in_transit" ? `t${block.transferId}` : block.kind === "requested" ? `r${block.requestId}` : "none";
    const group = groups.get(key) ?? { key, text: "", names: [] };
    group.names.push(item.productName);
    const n = group.names.length;
    group.text =
      block.kind === "in_transit"
        ? `🚚 ${productsText(n)} ya ${n === 1 ? "va" : "van"} en camino (traslado #${block.transferId}): falta que la caja confirme que ${n === 1 ? "llegó" : "llegaron"}.`
        : block.kind === "requested"
          ? `📝 ${productsText(n)} ya ${n === 1 ? "está pedido" : "están pedidos"} (pedido #${block.requestId}): falta que Almacén-Home ${n === 1 ? "lo" : "los"} despache.`
          : `📦 ${productsText(n)} sin stock en Almacén-Home: ${n === 1 ? "pídelo" : "pídelos"} al proveedor.`;
    groups.set(key, group);
  }
  return [...groups.values()];
}
