"use client";

import { ListIcon } from "lucide-react";
import {
  FORM_DIALOG_CONTENT,
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
} from "@/components/admin/form-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import {
  TRANSFER_SHORTAGE_REASON_LABELS,
  TRANSFER_SHORTAGE_STATUS_LABELS,
  type StockTransferLine,
} from "@/domain/entities/receiving";
import { cn } from "@/lib/utils";

// Every line of a transfer (it can carry dozens): what left the Almacén and
// what the till counted, shortages highlighted. The table row only shows a
// summary.
export function TransferLinesDialog({
  transferId,
  route,
  lines,
  note,
}: {
  transferId: number;
  // "Almacén-Home → Corpac-Hco".
  route: string;
  lines: StockTransferLine[];
  note: string | null;
}) {
  const sent = lines.reduce((sum, l) => sum + l.units, 0);
  const received = lines.every((l) => l.receivedUnits !== null)
    ? lines.reduce((sum, l) => sum + (l.receivedUnits ?? 0), 0)
    : null;
  return (
    <Dialog>
      <DialogTrigger render={<Button size="xs" variant="outline">Ver detalle</Button>} />
      <DialogContent className={cn(FORM_DIALOG_CONTENT, "sm:max-w-xl")}>
        <FormDialogHeader
          icon={ListIcon}
          title={`Traslado #${transferId}`}
          description={`${route} · ${lines.length} ${lines.length === 1 ? "producto" : "productos"} · ${sent} und enviadas${
            received !== null && received !== sent ? ` · ${received} recibidas` : ""
          }`}
        />
        <FormDialogBody className="gap-2 p-0">
          {note && <p className="border-b px-5 py-2 text-sm text-muted-foreground">📝 {note}</p>}
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-background text-xs text-muted-foreground uppercase">
              <tr className="border-b">
                <th className="px-5 py-2 text-left font-medium">Producto</th>
                <th className="px-2 py-2 text-right font-medium">Enviado</th>
                <th className="px-5 py-2 text-right font-medium">Recibido</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const short = line.receivedUnits !== null && line.receivedUnits < line.units;
                return (
                  <tr
                    key={line.itemId}
                    className={cn("border-b last:border-0", short && "bg-rose-500/10 text-rose-800 dark:text-rose-300")}
                  >
                    <td className="px-5 py-1.5">
                      {line.productName}
                      {short && (
                        <span className="block text-xs">
                          Faltan {line.units - (line.receivedUnits ?? 0)}
                          {line.shortageReason &&
                            ` · ${TRANSFER_SHORTAGE_REASON_LABELS[line.shortageReason].toLowerCase()}`}
                          {line.shortageStatus && ` · ${TRANSFER_SHORTAGE_STATUS_LABELS[line.shortageStatus]}`}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{line.units}</td>
                    <td className="px-5 py-1.5 text-right tabular-nums">
                      {line.receivedUnits ?? <span className="text-muted-foreground">En camino</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </FormDialogBody>
        <FormDialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cerrar</DialogClose>
        </FormDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
