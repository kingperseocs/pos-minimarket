"use client";

import { WifiOffIcon } from "lucide-react";
import { useState } from "react";
import type { StockTransfer } from "@/domain/entities/receiving";
import { useIsOnline } from "@/hooks/use-online-status";
import { ReceiveCard } from "./incoming-transfers";

// One checklist card per transfer on its way to the kiosk. Confirming one
// takes it off the list (the page refreshes into "Recibidos").
export function IncomingChecklist({ transfers }: { transfers: StockTransfer[] }) {
  const isOnline = useIsOnline();
  const [done, setDone] = useState<number[]>([]);
  const pending = transfers.filter((t) => !done.includes(t.id));
  return (
    <div className="flex flex-col gap-3">
      {!isOnline && (
        <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          <WifiOffIcon className="size-4 shrink-0" aria-hidden />
          Sin internet: podrás confirmar cuando vuelva la conexión.
        </p>
      )}
      {pending.map((transfer) => (
        <div key={transfer.id} className="rounded-xl bg-card shadow-sm">
          <ReceiveCard
            transfer={transfer}
            disabled={!isOnline}
            onDone={() => setDone((prev) => [...prev, transfer.id])}
          />
        </div>
      ))}
    </div>
  );
}
