import { ArrowRightIcon, ClipboardListIcon } from "lucide-react";
import Link from "next/link";
import type { Route } from "next";
import { Button } from "@/components/ui/button";
import {
  TRANSFER_REQUEST_PRIORITY_ICONS,
  TRANSFER_REQUEST_PRIORITY_LABELS,
  type TransferRequest,
} from "@/domain/entities/receiving";
import { cn } from "@/lib/utils";
import { displayLocationName } from "@/domain/services/location-display";
import { requestLineText } from "@/domain/services/transfer-request";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";
import { CancelRequestButton } from "./cancel-request-button";

const dateTimeFormat = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: STORE_TIME_ZONE,
});

// 📝 Requests waiting for Almacén-Home: "Preparar" opens the transfer with
// the quantities already in; the admin may also cancel them.
export function TransferRequestList({
  requests,
  prepareHref,
  canCancel = false,
}: {
  requests: TransferRequest[];
  prepareHref: (id: number) => Route;
  canCancel?: boolean;
}) {
  if (requests.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <ClipboardListIcon className="size-4 text-amber-600" aria-hidden />
        Pedidos por preparar ({requests.length})
      </h2>
      <ul className="flex flex-col gap-2">
        {requests.map((request) => {
          const units = request.lines.reduce((sum, line) => sum + line.units, 0);
          return (
            <li
              key={request.id}
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background p-3",
                request.priority === "high" && "border-rose-400 ring-1 ring-rose-300 dark:border-rose-500/60",
              )}
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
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
                </p>
                <p className="text-xs text-muted-foreground">
                  {request.requestedByName ?? "Administrador"} ·{" "}
                  {dateTimeFormat.format(request.createdAt)} · {request.lines.length}{" "}
                  {request.lines.length === 1 ? "producto" : "productos"}, {units} und
                </p>
                <p className="mt-1 line-clamp-2 text-xs">
                  {request.lines.map((l) => `${l.productName} × ${requestLineText(l)}`).join(" · ")}
                </p>
                {request.note && <p className="mt-1 text-xs text-muted-foreground">📝 {request.note}</p>}
              </div>
              <div className="flex items-center gap-1">
                {canCancel && <CancelRequestButton id={request.id} />}
                <Button size="sm" nativeButton={false} render={<Link href={prepareHref(request.id)} />}>
                  Preparar
                  <ArrowRightIcon data-icon="inline-end" />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
