"use client";

import { CircleAlertIcon, CircleCheckIcon, TruckIcon } from "lucide-react";
import Link from "next/link";
import { LiveRefresh } from "@/components/layout/live-refresh";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { listIncomingTransfers, receiveTransfer } from "@/actions/inventory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  TRANSFER_REQUEST_PRIORITY_ICONS,
  TRANSFER_REQUEST_PRIORITY_LABELS,
  TRANSFER_SHORTAGE_REASON_LABELS,
  type StockTransfer,
  type TransferShortageReason,
} from "@/domain/entities/receiving";
import { displayLocationName } from "@/domain/services/location-display";
import { useIsOnline } from "@/hooks/use-online-status";
import { cn } from "@/lib/utils";
import { requestIdsText } from "@/domain/services/transfer-request";
import { safeAction } from "@/lib/safe-action";
import { setIncomingCount } from "./incoming-count-store";

const REASONS = Object.keys(TRANSFER_SHORTAGE_REASON_LABELS) as TransferShortageReason[];

const timeFormat = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  hour: "2-digit",
  minute: "2-digit",
});

// In the till's header, next to "Comprobantes": "Traslados" with how many
// are waiting to be checked (amber and pulsing while there are). It opens
// the transfers page, where the cashier checks them like a checklist; the
// units aren't sold until then and the admin hears it on Telegram.
export function IncomingTransfers({ initial }: { initial: StockTransfer[] }) {
  const [transfers, setTransfers] = useState(initial);
  const isOnline = useIsOnline();

  // The layout re-renders after a sale or a refresh: take its fresh list.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setTransfers(initial);
  }

  const refresh = useCallback(async () => {
    const result = await safeAction(() => listIncomingTransfers());
    if (result.ok) setTransfers(result.data);
  }, []);

  const waiting = transfers.length;
  // The phone's bottom bar shows the same number.
  useEffect(() => setIncomingCount(waiting), [waiting]);
  return (
    <>
    {/* A transfer dispatched while the till is open shows up at once. */}
    {isOnline && <LiveRefresh onChange={() => void refresh()} />}
    <Button
      size="sm"
      variant={waiting > 0 ? "default" : "outline"}
      nativeButton={false}
      render={<Link href="/pos/traslados" />}
      className={cn(
        "relative",
        waiting > 0 &&
          "animate-pulse bg-amber-500 text-white hover:bg-amber-600 motion-reduce:animate-none",
      )}
      title={waiting > 0 ? "Llegó mercadería: revísala y confirma" : "Traslados recibidos"}
    >
      <TruckIcon data-icon="inline-start" />
      <span className="hidden md:inline">Traslados</span>
      {waiting > 0 && (
        <span className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-amber-700">
          {waiting}
        </span>
      )}
    </Button>
    </>
  );
}

type Count = { received: string; reason: TransferShortageReason | null };

export function ReceiveCard({
  transfer,
  disabled,
  onDone,
}: {
  transfer: StockTransfer;
  disabled: boolean;
  onDone: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [note, setNote] = useState("");
  const [counts, setCounts] = useState<Record<number, Count>>(() =>
    Object.fromEntries(
      transfer.lines.map((line) => [line.itemId, { received: String(line.units), reason: null }]),
    ),
  );

  const parsed = transfer.lines.map((line) => {
    const count = counts[line.itemId];
    const received = count.received.trim() === "" ? NaN : Number(count.received);
    return { line, count, received, short: Number.isFinite(received) && received < line.units };
  });
  const invalid = parsed.some(
    ({ line, received }) => !Number.isInteger(received) || received < 0 || received > line.units,
  );
  const shortCount = parsed.filter((p) => p.short).length;
  const missingReason = parsed.some((p) => p.short && !p.count.reason);

  function update(itemId: number, patch: Partial<Count>) {
    setCounts((all) => ({ ...all, [itemId]: { ...all[itemId], ...patch } }));
  }

  function submit() {
    startTransition(async () => {
      const result = await safeAction(() => receiveTransfer({
        transferId: transfer.id,
        note,
        lines: parsed.map(({ line, received, count }) => ({
          itemId: line.itemId,
          receivedUnits: received,
          reason: received < line.units ? count.reason : null,
        })),
      }));
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (shortCount === 0) {
        toast.success(`Traslado #${transfer.id} recibido conforme`, {
          description: "Ya se puede vender en caja. El administrador fue avisado.",
        });
      } else {
        toast.warning(`Traslado #${transfer.id} recibido con faltantes`, {
          description: "Entró lo que llegó. El administrador fue avisado de lo que falta.",
        });
      }
      onDone();
      router.refresh();
    });
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border p-3">
      <div>
        <p className="font-semibold">
          Traslado #{transfer.id} de {displayLocationName(transfer.fromName)}
        </p>
        <p className="text-xs text-muted-foreground">
          Salió a las <strong className="text-foreground">{timeFormat.format(new Date(transfer.createdAt))}</strong>
          {transfer.createdByName && (
            <>
              {" "}
              · despachó <strong className="text-foreground">{transfer.createdByName}</strong>
            </>
          )}
        </p>
        {transfer.requestIds.length > 0 && transfer.requestPriority && (
          <p className="mt-1 text-xs">
            📝 <strong>{requestIdsText(transfer.requestIds)}</strong> ·{" "}
            {TRANSFER_REQUEST_PRIORITY_ICONS[transfer.requestPriority]}{" "}
            <strong>Prioridad {TRANSFER_REQUEST_PRIORITY_LABELS[transfer.requestPriority].toLowerCase()}</strong>
          </p>
        )}
        {transfer.note && <p className="mt-1 text-sm">📝 {transfer.note}</p>}
      </div>

      <ul className="flex flex-col gap-2">
        {parsed.map(({ line, count, short }) => (
          <li
            key={line.itemId}
            className={cn(
              "flex flex-col gap-2 rounded-md border p-2",
              short && "border-amber-500/40 bg-amber-500/10",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold break-words">{line.productName}</p>
                <p className="text-xs text-muted-foreground">
                  Enviaron{" "}
                  <strong className="text-foreground tabular-nums">
                    {line.units} {line.units === 1 ? "und" : "unds"}
                  </strong>
                </p>
              </div>
              <label className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
                Llegaron
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={line.units}
                  value={count.received}
                  onChange={(e) => update(line.itemId, { received: e.target.value })}
                  aria-label={`Unidades de ${line.productName} que llegaron`}
                  className="h-10 w-20 text-right text-base font-bold tabular-nums"
                  disabled={disabled || isPending}
                />
              </label>
            </div>
            {short && (
              <Select
                value={count.reason}
                onValueChange={(value) =>
                  update(line.itemId, { reason: (value as TransferShortageReason | null) ?? null })
                }
                items={REASONS.map((r) => ({ value: r, label: TRANSFER_SHORTAGE_REASON_LABELS[r] }))}
              >
                <SelectTrigger className="w-full" aria-label="¿Por qué faltan?">
                  <SelectValue placeholder="¿Por qué faltan?" />
                </SelectTrigger>
                <SelectContent>
                  {REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {TRANSFER_SHORTAGE_REASON_LABELS[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </li>
        ))}
      </ul>

      {/* Always at hand: anything worth telling the admin, even when all arrived. */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`receive-note-${transfer.id}`} className="text-sm font-medium">
          Observaciones <span className="font-normal text-muted-foreground">(opcional)</span>
        </label>
        <Textarea
          id={`receive-note-${transfer.id}`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          rows={2}
          placeholder="Ej. Una caja llegó húmeda, la puse adelante."
          disabled={disabled || isPending}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Button
          onClick={submit}
          disabled={disabled || isPending || invalid || missingReason}
          className={cn(shortCount > 0 && "bg-amber-600 text-white hover:bg-amber-700")}
        >
          {shortCount === 0 ? (
            <CircleCheckIcon data-icon="inline-start" />
          ) : (
            <CircleAlertIcon data-icon="inline-start" />
          )}
          {isPending
            ? "Confirmando..."
            : shortCount === 0
              ? "Todo conforme"
              : `Confirmar con faltantes (${shortCount})`}
        </Button>
        {missingReason && (
          <p className="text-center text-xs text-muted-foreground">
            Elige por qué faltan unidades para poder confirmar.
          </p>
        )}
      </div>
    </section>
  );
}
