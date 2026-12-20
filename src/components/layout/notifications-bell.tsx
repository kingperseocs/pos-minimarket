"use client";

import { displayLocationName } from "@/domain/services/location-display";
import {
  ArrowRightIcon,
  BellIcon,
  BellOffIcon,
  CalendarClockIcon,
  PackageXIcon,
  StoreIcon,
  TruckIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ExpiryBadge } from "@/components/expiry-badge";
import { ExpiryHelp } from "@/components/expiry-help";
import { STOCK_TONE, StockBadge } from "@/components/stock-state";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { ExpiringLot } from "@/domain/entities/inventory";
import { TRANSFER_SHORTAGE_REASON_LABELS, type StockTransfer } from "@/domain/entities/receiving";
import { expiryInfo } from "@/domain/services/expiry";
import { type StockAlert, stockAlertText } from "@/domain/services/stock-alert";
import { cn } from "@/lib/utils";
import { StockLegend } from "@/components/stock-legend";
import { QuickRestock, type RestockData } from "@/components/admin/inventory/quick-restock";
import { requestIdsText } from "@/domain/services/transfer-request";

// Admin notifications, opened from the bell in the header: lots expired or
// about to, and the products running out. All computed live from the stock.
export function NotificationsBell({
  alerts = [],
  expiring,
  transfers = [],
  staleTransferIds = [],
  restock,
}: {
  alerts?: StockAlert[];
  expiring?: { lots: ExpiringLot[]; todayKey: string };
  transfers?: StockTransfer[];
  staleTransferIds?: number[];
  // Products running out at Corpac-Hco, ready to ask the Almacén for.
  restock?: RestockData;
}) {
  const [open, setOpen] = useState(false);
  const store = alerts.filter((a) => a.place === "store");
  const warehouse = alerts.filter((a) => a.place === "warehouse");
  const lots = expiring?.lots ?? [];
  const expiredCount = lots.filter(
    (l) => expiry(l, expiring?.todayKey ?? "") === "expired",
  ).length;
  const lowCount = new Set(alerts.map((a) => a.productId)).size;
  const inTransit = transfers.filter((t) => t.status === "in_transit");
  const shortages = transfers.filter((t) => t.lines.some((l) => l.shortageStatus === "open"));
  const count = lowCount + lots.length + inTransit.length + shortages.length;
  const urgent =
    expiredCount > 0 ||
    shortages.length > 0 ||
    staleTransferIds.length > 0 ||
    alerts.some((a) => a.state !== "low");

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative size-9 rounded-full"
            aria-label={count > 0 ? `Notificaciones: ${count} avisos` : "Notificaciones"}
            title="Notificaciones"
          />
        }
      >
        <BellIcon className="size-5" aria-hidden />
        {count > 0 && (
          <span
            aria-hidden
            className={cn(
              "absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ring-2 ring-background",
              urgent ? "bg-red-600" : "bg-amber-500",
            )}
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-sm">
        <SheetHeader className="border-b">
          <SheetTitle className="flex items-center gap-2">
            <BellIcon className="size-4" aria-hidden />
            Notificaciones
            {lowCount > 0 && <StockLegend showLevelsLink />}
          </SheetTitle>
          <SheetDescription>
            {count > 0
              ? summary(lowCount, lots.length, expiredCount, inTransit.length, shortages.length)
              : "Avisos importantes del sistema."}
          </SheetDescription>
        </SheetHeader>
        {count === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <BellOffIcon className="size-6" aria-hidden />
            </span>
            <div className="space-y-1">
              <p className="font-medium">No tienes notificaciones</p>
              <p className="text-sm text-muted-foreground">
                Aquí verás los productos que se están acabando y los lotes por vencer.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
            <TransferGroup
              icon={PackageXIcon}
              title="Faltantes en traslados"
              transfers={shortages}
              onNavigate={() => setOpen(false)}
            />
            <TransferGroup
              icon={TruckIcon}
              title="Traslados en camino"
              transfers={inTransit}
              staleIds={staleTransferIds}
              onNavigate={() => setOpen(false)}
            />
            {expiring && lots.length > 0 && (
              <ExpiryGroup lots={lots} todayKey={expiring.todayKey} onNavigate={() => setOpen(false)} />
            )}
            {restock ? (
              <QuickRestock data={restock} onDone={() => setOpen(false)} />
            ) : (
              <AlertGroup
                icon={StoreIcon}
                title="Reponer en Corpac-Hco"
                alerts={store}
                href="/admin/inventory/traslados/pedido"
                linkLabel="Pedir a Almacén-Home"
                onNavigate={() => setOpen(false)}
              />
            )}
            <AlertGroup
              icon={TruckIcon}
              title="Pedir al proveedor"
              alerts={warehouse}
              href="/admin/inventory?estado=por-acabarse"
              linkLabel="Ver en inventario"
              onNavigate={() => setOpen(false)}
            />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function AlertGroup({
  icon: Icon,
  title,
  alerts,
  href,
  linkLabel,
  onNavigate,
}: {
  icon: typeof StoreIcon;
  title: string;
  alerts: StockAlert[];
  href: "/admin/inventory/traslados/pedido" | "/admin/inventory?estado=por-acabarse";
  linkLabel: string;
  onNavigate: () => void;
}) {
  if (alerts.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="size-4 text-primary" aria-hidden />
          {title}
          <span className="text-muted-foreground">({alerts.length})</span>
        </h3>
        <Link href={href} onClick={onNavigate} className="flex items-center gap-1 text-xs text-primary hover:underline">
          {linkLabel}
          <ArrowRightIcon className="size-3" />
        </Link>
      </div>
      <ul className="flex flex-col gap-1.5">
        {alerts.slice(0, 30).map((a) => (
          <li
            key={`${a.place}-${a.productId}`}
            className={cn("flex items-start justify-between gap-2 rounded-lg border p-2.5", STOCK_TONE[a.state].cell)}
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{a.productName}</p>
              <p className="text-xs text-muted-foreground">{stockAlertText(a.state, a.place, a.units)}</p>
            </div>
            <StockBadge state={a.state} units={Math.max(a.units, 0)} className="shrink-0" />
          </li>
        ))}
        {alerts.length > 30 && (
          <li className="text-center text-xs text-muted-foreground">y {alerts.length - 30} más…</li>
        )}
      </ul>
    </section>
  );
}

const expiry = (lot: ExpiringLot, todayKey: string) =>
  expiryInfo(lot.expiresAt, todayKey, lot.warningDays).status;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// "1 traslado con faltantes · 2 lotes por vencer (1 vencido) · 3 productos se están acabando."
function summary(low: number, lots: number, expired: number, inTransit = 0, shortages = 0) {
  const parts = [
    shortages > 0 && plural(shortages, "traslado con faltantes", "traslados con faltantes"),
    inTransit > 0 && plural(inTransit, "traslado en camino", "traslados en camino"),
    lots > 0 && `${plural(lots, "lote vencido o por vencer", "lotes vencidos o por vencer")}${expired > 0 && expired < lots ? ` (${expired} ${expired === 1 ? "vencido" : "vencidos"})` : ""}`,
    low > 0 && `${plural(low, "producto se está", "productos se están")} acabando`,
  ].filter(Boolean);
  return `${parts.join(" · ")}.`;
}

// Expired first, then by date: what to pull off the shelf or put in front.
function ExpiryGroup({
  lots,
  todayKey,
  onNavigate,
}: {
  lots: ExpiringLot[];
  todayKey: string;
  onNavigate: () => void;
}) {
  const sorted = [...lots].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1 text-sm font-semibold">
          <CalendarClockIcon className="mr-1 size-4 text-primary" aria-hidden />
          Vencidos y por vencer
          <span className="text-muted-foreground">({lots.length})</span>
          <ExpiryHelp />
        </h3>
        <Link
          href="/admin/inventory"
          onClick={onNavigate}
          className="flex items-center gap-1 text-xs text-primary hover:underline"
        >
          Ver inventario
          <ArrowRightIcon className="size-3" />
        </Link>
      </div>
      <ul className="flex flex-col gap-1.5">
        {sorted.slice(0, 30).map((lot) => {
          const expired = expiry(lot, todayKey) === "expired";
          return (
            <li
              key={lot.lotId}
              className={cn(
                "flex items-start justify-between gap-2 rounded-lg border p-2.5",
                expired ? "bg-red-50 dark:bg-red-500/10" : "bg-amber-50 dark:bg-amber-500/10",
              )}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{lot.productName}</p>
                <p className="text-xs text-muted-foreground">
                  {plural(lot.quantity, "unidad", "unidades")} en {displayLocationName(lot.locationName)}:{" "}
                  {expired ? "retíralo, no se vende" : "ponlo adelante u ofértalo"}
                </p>
              </div>
              <ExpiryBadge
                expiresAt={lot.expiresAt}
                todayKey={todayKey}
                warningDays={lot.warningDays}
                className="shrink-0"
              />
            </li>
          );
        })}
        {lots.length > 30 && (
          <li className="text-center text-xs text-muted-foreground">y {lots.length - 30} más…</li>
        )}
      </ul>
    </section>
  );
}

const timeFormat = new Intl.DateTimeFormat("es-PE", {
  timeZone: "America/Lima",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

// Transfers the admin should know about: on their way to the kiosk (also the
// ones the Almacén sent without a request) and those that arrived short.
function TransferGroup({
  icon: Icon,
  title,
  transfers,
  staleIds = [],
  onNavigate,
}: {
  icon: typeof TruckIcon;
  title: string;
  transfers: StockTransfer[];
  staleIds?: number[];
  onNavigate: () => void;
}) {
  if (transfers.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="size-4 text-primary" aria-hidden />
          {title}
          <span className="text-muted-foreground">({transfers.length})</span>
        </h3>
        <Link
          href="/admin/inventory/traslados"
          onClick={onNavigate}
          className="flex items-center gap-1 text-xs text-primary hover:underline"
        >
          Ver traslados
          <ArrowRightIcon className="size-3" />
        </Link>
      </div>
      <ul className="flex flex-col gap-1.5">
        {transfers.slice(0, 20).map((t) => {
          const units = t.lines.reduce((sum, l) => sum + l.units, 0);
          const short = t.lines.filter((l) => l.shortageStatus === "open");
          const stale = staleIds.includes(t.id);
          return (
            <li
              key={t.id}
              className={cn(
                "rounded-lg border p-2.5",
                short.length > 0 || stale
                  ? "bg-red-50 dark:bg-red-500/10"
                  : "bg-sky-50 dark:bg-sky-500/10",
              )}
            >
              <p className="text-sm font-medium">
                Traslado #{t.id} a {displayLocationName(t.toName)}
              </p>
              {short.length > 0 ? (
                <ul className="mt-0.5 text-xs text-muted-foreground">
                  {short.map((l) => (
                    <li key={l.itemId}>
                      {l.productName}: llegaron {l.receivedUnits ?? 0} de {l.units}
                      {l.shortageReason && ` · ${TRANSFER_SHORTAGE_REASON_LABELS[l.shortageReason].toLowerCase()}`}
                    </li>
                  ))}
                  {t.receivedByName && <li>Revisó {t.receivedByName}</li>}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {t.requestIds.length > 0 ? requestIdsText(t.requestIds) : "Sin pedido"} ·{" "}
                  {plural(units, "unidad", "unidades")} · despachó{" "}
                  {t.createdByName ?? "—"} el {timeFormat.format(new Date(t.createdAt))}. Falta
                  que {displayLocationName(t.toName)} confirme.
                  {stale && (
                    <span className="mt-0.5 block font-medium text-red-700 dark:text-red-400">
                      ⏳ Lleva más de 2 horas sin confirmar: esos productos no se venden.
                    </span>
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
