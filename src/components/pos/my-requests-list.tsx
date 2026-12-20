import { ClipboardListIcon } from "lucide-react";
import { CancelRequestButton } from "@/components/admin/inventory/cancel-request-button";
import { EmptyState } from "@/components/empty-state";
import {
  TRANSFER_REQUEST_PRIORITY_ICONS,
  TRANSFER_REQUEST_PRIORITY_LABELS,
  TRANSFER_REQUEST_STATUS_LABELS,
  type TransferRequest,
} from "@/domain/entities/receiving";
import { requestLineText } from "@/domain/services/transfer-request";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";
import { cn } from "@/lib/utils";

const dateTimeFormat = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: STORE_TIME_ZONE,
});

// The till's requests to Almacén-Home, newest first. The cashier cancels
// their own while the warehouse keeper has not dispatched them.
export function MyRequestsList({ requests, userId }: { requests: TransferRequest[]; userId: number }) {
  if (requests.length === 0) {
    return (
      <EmptyState
        icon={ClipboardListIcon}
        title="Todavía no hay pedidos"
        description="En la pestaña Pedir aparece lo que se está acabando: marca y envía."
      />
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {requests.map((request) => {
        const units = request.lines.reduce((sum, line) => sum + line.units, 0);
        return (
          <li
            key={request.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background p-3"
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                📝 Pedido #{request.id}
                <span
                  className={cn(
                    "rounded-md px-1.5 py-0.5 text-xs font-semibold",
                    request.status === "pending" && "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200",
                    request.status === "dispatched" &&
                      "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200",
                    request.status === "cancelled" && "bg-muted text-muted-foreground",
                  )}
                >
                  {TRANSFER_REQUEST_STATUS_LABELS[request.status]}
                </span>
                <span className="text-xs text-muted-foreground">
                  {TRANSFER_REQUEST_PRIORITY_ICONS[request.priority]} {TRANSFER_REQUEST_PRIORITY_LABELS[request.priority]}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                {request.requestedByName ?? "Administrador"} · {dateTimeFormat.format(request.createdAt)} ·{" "}
                {request.lines.length} {request.lines.length === 1 ? "producto" : "productos"}, {units} und
              </p>
              <p className="mt-1 line-clamp-2 text-xs">
                {request.lines.map((l) => `${l.productName} × ${requestLineText(l)}`).join(" · ")}
              </p>
            </div>
            {request.status === "pending" && request.requestedById === userId && (
              <CancelRequestButton id={request.id} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
