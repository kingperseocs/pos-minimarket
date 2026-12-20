"use client";

import { ClipboardListIcon, PackageCheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  TRANSFER_REQUEST_PRIORITY_ICONS,
  TRANSFER_REQUEST_PRIORITY_LABELS,
  type TransferRequest,
} from "@/domain/entities/receiving";
import { displayLocationName } from "@/domain/services/location-display";
import { requestLineText } from "@/domain/services/transfer-request";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";
import { cn } from "@/lib/utils";

const dateTimeFormat = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: STORE_TIME_ZONE,
});

// 📝 The keeper ticks the requests to send together (only for one point at
// a time) and prepares them as a single transfer: one trip, one arrival.
export function TransferRequestPicker({
  requests,
  openIds,
  basePath,
}: {
  // Pending, most urgent first.
  requests: TransferRequest[];
  // The ones already in the form below.
  openIds: number[];
  basePath: string;
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<number[]>(openIds);
  if (requests.length === 0) return null;

  // The point of what is ticked: the others can't travel in the same transfer.
  const pointId = requests.find((r) => picked.includes(r.id))?.toLocationId ?? null;
  const samePoint = requests.filter((r) => pointId === null || r.toLocationId === pointId);
  const allPicked = samePoint.every((r) => picked.includes(r.id));
  const unchanged = picked.length === openIds.length && picked.every((id) => openIds.includes(id));

  function toggle(id: number, on: boolean) {
    setPicked((prev) => (on ? [...prev, id] : prev.filter((x) => x !== id)));
  }

  function prepare() {
    const ordered = requests.filter((r) => picked.includes(r.id)).map((r) => r.id);
    router.push(`${basePath}?pedidos=${ordered.join(",")}` as Parameters<typeof router.push>[0]);
  }

  return (
    <section className="flex flex-col gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <ClipboardListIcon className="size-4 text-amber-600" aria-hidden />
          Pedidos por preparar ({requests.length})
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() =>
            setPicked(allPicked ? [] : samePoint.map((r) => r.id))
          }
        >
          {allPicked ? "Desmarcar todos" : "Marcar todos"}
        </Button>
      </div>
      <ul className="flex flex-col gap-2">
        {requests.map((request) => {
          const units = request.lines.reduce((sum, line) => sum + line.units, 0);
          const otherPoint = pointId !== null && request.toLocationId !== pointId;
          const on = picked.includes(request.id);
          const id = `request-${request.id}`;
          return (
            <li
              key={request.id}
              className={cn(
                "flex items-start gap-3 rounded-lg border bg-background p-3",
                request.priority === "high" && "border-rose-400 ring-1 ring-rose-300 dark:border-rose-500/60",
                otherPoint && "opacity-60",
              )}
            >
              <input
                id={id}
                type="checkbox"
                className="mt-1 size-4 shrink-0 accent-primary"
                checked={on}
                disabled={otherPoint}
                onChange={(e) => toggle(request.id, e.target.checked)}
              />
              <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  📝 Pedido #{request.id} para {displayLocationName(request.toName)}
                  <span
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-xs font-semibold",
                      request.priority === "high" && "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200",
                      request.priority === "medium" && "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
                      request.priority === "low" && "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
                    )}
                  >
                    {TRANSFER_REQUEST_PRIORITY_ICONS[request.priority]} {TRANSFER_REQUEST_PRIORITY_LABELS[request.priority]}
                  </span>
                </span>
                <span className="block text-xs text-muted-foreground">
                  {request.requestedByName ?? "Administrador"} · {dateTimeFormat.format(request.createdAt)} ·{" "}
                  {request.lines.length} {request.lines.length === 1 ? "producto" : "productos"}, {units} und
                </span>
                <span className="mt-1 line-clamp-2 block text-xs">
                  {request.lines.map((l) => `${l.productName} × ${requestLineText(l)}`).join(" · ")}
                </span>
                {request.note && <span className="mt-1 block text-xs text-muted-foreground">📝 {request.note}</span>}
                {otherPoint && (
                  <span className="mt-1 block text-xs text-amber-800 dark:text-amber-300">
                    Es para otro punto: va en otro traslado.
                  </span>
                )}
              </label>
            </li>
          );
        })}
      </ul>
      <Button type="button" onClick={prepare} disabled={picked.length === 0 || unchanged} className="self-end">
        <PackageCheckIcon data-icon="inline-start" />
        {unchanged && picked.length > 0
          ? `Abajo: ${picked.length === 1 ? "1 pedido" : `${picked.length} pedidos`} en un traslado`
          : `Preparar ${picked.length === 1 ? "1 pedido" : `${picked.length} pedidos`} juntos`}
      </Button>
    </section>
  );
}
