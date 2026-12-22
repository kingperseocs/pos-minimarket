"use client";

import {
  BadgePercentIcon,
  CakeIcon,
  CheckIcon,
  ChevronDownIcon,
  MinusIcon,
  PlusIcon,
  ShoppingBasketIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { PointsInfo, type PointsRules } from "@/components/points-info";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { PaymentType } from "@/domain/entities/sale";
import { MAX_LINE_QUANTITY } from "@/hooks/use-cart";
import { useState } from "react";
import type { LinePricing, SalePricing } from "@/domain/services/sale-pricing";
import { formatSoles } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { CartItem } from "@/types";
import { PaymentMethodPicker } from "./payment-method-picker";

import type { AppliedWorker } from "./worker-discount-dialog";

export type PromoOption = { id: number; name: string; percent: number };

export function CartPanel({
  items,
  pricing,
  worker,
  workerNotice,
  onAddWorker,
  onRemoveWorker,
  paymentType,
  onPaymentTypeChange,
  onIncrease,
  onDecrease,
  onSetQuantity,
  maxQuantityOf,
  onRemove,
  onCheckout,
  gift,
  onToggleGift,
  promoOptions,
  promo,
  onSelectPromo,
  onLinePromo,
  tickets,
  discountBlocked,
  points,
  onRedeem,
  onCancelRedeem,
  showTitle = true,
}: {
  items: CartItem[];
  pricing: SalePricing;
  // Airport worker attached to this sale (staff discount), if any.
  worker: AppliedWorker | null;
  // Why the worker's discount doesn't apply in full (daily cap, units).
  workerNotice: string | null;
  onAddWorker: () => void;
  onRemoveWorker: () => void;
  paymentType: PaymentType;
  onPaymentTypeChange: (paymentType: PaymentType) => void;
  onIncrease: (productId: number) => void;
  onDecrease: (productId: number) => void;
  // Quantity typed in the line's box (clamped to 1–100 there).
  onSetQuantity: (productId: number, quantity: number) => void;
  // Units on the shop floor per product: the + stops there.
  maxQuantityOf: ReadonlyMap<number, number>;
  onRemove: (productId: number) => void;
  onCheckout: () => void;
  // Set on the worker's birthday while this year's gift is unused: products
  // up to maxAmount can be marked as the gift.
  gift: { maxAmount: number } | null;
  onToggleGift: (productId: number) => void;
  // Percentages the admin offers (Descuentos) and the one chosen for the
  // identified worker; only shown once a worker is attached.
  promoOptions: PromoOption[];
  promo: PromoOption | null;
  onSelectPromo: (promo: PromoOption | null) => void;
  // Another percentage for one discounted product (null: the sale's).
  onLinePromo: (productId: number, promoId: number | null) => void;
  // The worker's discount tickets once a percentage is chosen: how many,
  // how many are on a product, and tapping a square to move one.
  tickets: { total: number; used: number; onToggle: (productId: number, add: boolean) => void } | null;
  // The worker used up today's discounted purchases.
  discountBlocked: boolean;
  // The identified worker's points: balance (minus redemptions waiting to
  // sync on this till), rules, and what they can take off this sale.
  points: {
    balance: number;
    rules: PointsRules;
    redeemableSoles: number;
    redeemablePoints: number;
  } | null;
  onRedeem: () => void;
  onCancelRedeem: () => void;
  // The mobile Sheet already renders its own title.
  showTitle?: boolean;
}) {
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  const giftChosen = pricing.giftTotal > 0;

  return (
    <div className="flex h-full flex-col">
      {showTitle && (
        <div className="mb-3 flex items-center gap-2">
          <ShoppingBasketIcon className="size-5 text-brand-blue" aria-hidden />
          <h2 className="font-heading font-semibold">Cesta</h2>
          {units > 0 && (
            <Badge variant="secondary" className="ml-auto tabular-nums">
              {units} {units === 1 ? "unidad" : "unidades"}
            </Badge>
          )}
        </div>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto">
        {items.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
            <ShoppingBasketIcon className="size-10 opacity-30" aria-hidden />
            Toca un producto para agregarlo
          </div>
        )}
        {items.map((item, index) => {
          // Same order as the cart: priceSale() prices line by line.
          const line = pricing.lines[index];
          return (
            <div
              key={item.productId}
              className="flex items-center justify-between gap-2 border-b pb-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.name}</p>
                {line && tickets && pricing.promo && (
                  <DiscountSquares
                    name={item.name}
                    paid={item.quantity - (line.isGift ? 1 : 0)}
                    discounted={line.discountedQuantity}
                    percent={line.percent || pricing.promo.percent}
                    onToggle={(add) => tickets.onToggle(item.productId, add)}
                  />
                )}
                <LinePrice
                  item={item}
                  line={line}
                  discount={
                    line && line.discountedQuantity > 0 && pricing.promo
                      ? {
                          options: promoOptions,
                          sale: pricing.promo,
                          onPick: (promoId) =>
                            onLinePromo(item.productId, promoId === pricing.promo?.id ? null : promoId),
                        }
                      : null
                  }
                />
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="icon-sm"
                  variant="outline"
                  aria-label={`Quitar una unidad de ${item.name}`}
                  onClick={() => onDecrease(item.productId)}
                >
                  <MinusIcon />
                </Button>
                <QuantityInput
                  key={item.quantity}
                  name={item.name}
                  value={item.quantity}
                  onCommit={(quantity) => onSetQuantity(item.productId, quantity)}
                />
                <Button
                  size="icon-sm"
                  variant="outline"
                  aria-label={`Agregar una unidad de ${item.name}`}
                  title={
                    item.quantity >= (maxQuantityOf.get(item.productId) ?? MAX_LINE_QUANTITY)
                      ? "No hay más en Corpac-Hco"
                      : undefined
                  }
                  disabled={
                    item.quantity >= Math.min(MAX_LINE_QUANTITY, maxQuantityOf.get(item.productId) ?? MAX_LINE_QUANTITY)
                  }
                  onClick={() => onIncrease(item.productId)}
                >
                  <PlusIcon />
                </Button>
                {(item.isGift || (gift && !giftChosen && item.unitPrice <= gift.maxAmount)) && (
                  <Button
                    size="icon-sm"
                    variant={item.isGift ? "default" : "ghost"}
                    className={
                      item.isGift
                        ? "bg-brand-orange text-white hover:bg-brand-orange/90"
                        : "text-brand-orange hover:bg-brand-orange/10 hover:text-brand-orange"
                    }
                    aria-label={
                      item.isGift
                        ? `Quitar regalo de cumpleaños de ${item.name}`
                        : `Regalar ${item.name} por su cumpleaños`
                    }
                    aria-pressed={item.isGift}
                    title={item.isGift ? "Quitar regalo" : "Regalo de cumpleaños"}
                    onClick={() => onToggleGift(item.productId)}
                  >
                    <CakeIcon />
                  </Button>
                )}
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  aria-label={`Eliminar ${item.name} de la cesta`}
                  onClick={() => onRemove(item.productId)}
                >
                  <Trash2Icon />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3 space-y-4 border-t pt-4">
        {worker ? (
          <WorkerStrip
            worker={worker}
            onRemove={onRemoveWorker}
            options={promoOptions}
            promo={promo}
            onSelectPromo={onSelectPromo}
            discountBlocked={discountBlocked}
            empty={items.length === 0}
            tickets={tickets}
            belowMinimum={pricing.belowMinimum}
            notice={workerNotice}
            gift={gift && !giftChosen ? gift : null}
            points={points}
            redeemed={pricing.redeemTotal > 0}
            onRedeem={onRedeem}
            onCancelRedeem={onCancelRedeem}
          />
        ) : (
          <Button
            variant="outline"
            className="h-9 w-full justify-start gap-2 border-dashed"
            onClick={onAddWorker}
          >
            <BadgePercentIcon className="size-4 text-emerald-600" />
            <span className="font-medium">Descuento Trabajador</span>
            <span className="truncate text-xs text-muted-foreground">· escribe su DNI</span>
          </Button>
        )}

        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">
            Método de pago
          </p>
          <PaymentMethodPicker
            value={paymentType}
            onChange={onPaymentTypeChange}
          />
        </div>

        <div className="space-y-1">
          {(pricing.discountTotal > 0 || pricing.giftTotal > 0 || pricing.redeemTotal > 0) && (
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>Subtotal</span>
              <span className="tabular-nums">
                {formatSoles(pricing.subtotal)}
              </span>
            </div>
          )}
          {pricing.discountTotal > 0 && (
            <div className="flex justify-between text-sm font-medium text-emerald-700 dark:text-emerald-400">
              <span>
                {discountLabel(pricing)}
              </span>
              <span className="tabular-nums">
                −{formatSoles(pricing.discountTotal)}
              </span>
            </div>
          )}
          {pricing.giftTotal > 0 && (
            <div className="flex justify-between text-sm font-medium text-brand-orange">
              <span>Regalo de cumpleaños</span>
              <span className="tabular-nums">
                −{formatSoles(pricing.giftTotal)}
              </span>
            </div>
          )}
          {pricing.rounding !== 0 && (
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>Redondeo al sol</span>
              <span className="tabular-nums">
                {pricing.rounding > 0 ? "+" : "−"}
                {formatSoles(Math.abs(pricing.rounding))}
              </span>
            </div>
          )}
          {pricing.redeemTotal > 0 && (
            <div className="flex justify-between text-sm font-medium text-brand-orange">
              <span>Canje de {pricing.pointsRedeemed} puntos</span>
              <span className="tabular-nums">
                −{formatSoles(pricing.redeemTotal)}
              </span>
            </div>
          )}
          <div className="flex items-baseline justify-between">
            <span className="text-lg font-semibold">Total a cobrar</span>
            <span className="text-3xl font-bold tracking-tight tabular-nums">
              {formatSoles(pricing.total)}
            </span>
          </div>
          {worker && pricing.pointsEarned > 0 && (
            <p className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
              <SparklesIcon
                className="size-3.5 text-brand-orange"
                aria-hidden
              />
              {worker.fullName.split(" ")[0]} gana{" "}
              <strong className="tabular-nums">+{pricing.pointsEarned}</strong>{" "}
              puntos
            </p>
          )}
        </div>

        <Button
          className="h-14 w-full text-lg font-semibold"
          disabled={items.length === 0}
          onClick={onCheckout}
        >
          Cobrar
        </Button>
      </div>
    </div>
  );
}

// What the line costs, spelled out: "S/ 5.00 → S/ 4.00 c/u" when every unit
// has the discount, or "3 × S/ 4.00 + 2 × S/ 5.00" past the per-purchase
// limit. The gift unit shows apart.
function LinePrice({
  item,
  line,
  discount,
}: {
  item: CartItem;
  line: LinePricing | undefined;
  // Set only on a line that took the worker's discount: its percentage can
  // be switched to another of the admin's options.
  discount: { options: PromoOption[]; sale: { id: number; percent: number }; onPick: (promoId: number) => void } | null;
}) {
  if (!line) return null;
  const paid = item.quantity - (line.isGift ? 1 : 0);
  const discounted = line.discountedQuantity;
  const discountedPrice = item.unitPrice - line.discountUnitAmount;

  return (
    <p className="text-xs tabular-nums">
      {line.isGift && (
        <span className="font-semibold text-brand-orange">
          🎂 1 de regalo{paid > 0 ? " · " : ""}
        </span>
      )}
      {discounted > 0 && discounted === paid ? (
        <>
          <s className="text-muted-foreground">{formatSoles(item.unitPrice)}</s>{" "}
          <span className="font-medium text-emerald-700 dark:text-emerald-400">
            → {formatSoles(discountedPrice)} c/u
          </span>
        </>
      ) : discounted > 0 ? (
        <>
          <span className="font-medium text-emerald-700 dark:text-emerald-400">
            {discounted} × {formatSoles(discountedPrice)}
          </span>
          <span className="text-muted-foreground">
            {" "}
            + {paid - discounted} × {formatSoles(item.unitPrice)}
          </span>
        </>
      ) : paid > 0 ? (
        <span className="text-muted-foreground">{formatSoles(item.unitPrice)} c/u</span>
      ) : null}
      {discount && <LinePercent line={line} {...discount} />}
    </p>
  );
}

// The line's percentage as a small chip: green with the sale's, amber when
// the cashier picked another one for this product (it is audited). Tapping
// it lists the admin's options.
function LinePercent({
  line,
  options,
  sale,
  onPick,
}: {
  line: LinePricing;
  options: PromoOption[];
  sale: { id: number; percent: number };
  onPick: (promoId: number) => void;
}) {
  const changed = line.promoId !== null && line.promoId !== sale.id;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Descuento de este producto: ${line.percent}%. Cambiar`}
        className={cn(
          "ml-1.5 inline-flex h-5 items-center gap-0.5 rounded-full px-1.5 align-middle text-[11px] font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
          changed
            ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
            : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300",
        )}
      >
        −{line.percent}%
        <ChevronDownIcon className="size-3" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        <div className="px-2 py-1.5 text-xs text-muted-foreground">Descuento para este producto</div>
        {options.map((option) => (
          <DropdownMenuItem key={option.id} onClick={() => onPick(option.id)}>
            <span className="w-10 font-semibold tabular-nums">{option.percent}%</span>
            <span className="flex-1 truncate text-muted-foreground">{option.name}</span>
            {option.id === (line.promoId ?? sale.id) && <CheckIcon className="size-4" aria-hidden />}
          </DropdownMenuItem>
        ))}
        {changed && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onPick(sale.id)}>
              Volver a {sale.percent}% (el de la venta)
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// "Descuento trabajador 30%", or "(30% y 20%)" when a product took another.
function discountLabel(pricing: SalePricing) {
  const percents = [...new Set(pricing.lines.filter((l) => l.percent > 0).map((l) => l.percent))].sort(
    (a, b) => b - a,
  );
  if (percents.length === 0) return "Descuento trabajador";
  if (percents.length === 1) return `Descuento trabajador ${percents[0]}%`;
  return `Descuento trabajador (${percents.slice(0, -1).join("%, ")}% y ${percents.at(-1)}%)`;
}

// The line's units, typed instead of tapping + / − many times (an empanada
// and 4 cookies). Commits on Enter or when leaving the box; an empty or
// invalid entry goes back to the current quantity, and it never passes 100.
function QuantityInput({
  name,
  value,
  onCommit,
}: {
  name: string;
  value: number;
  onCommit: (quantity: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  function commit() {
    const typed = Number.parseInt(draft, 10);
    if (!Number.isFinite(typed) || typed < 1) {
      setDraft(String(value));
      return;
    }
    const quantity = Math.min(typed, MAX_LINE_QUANTITY);
    setDraft(String(quantity));
    if (quantity !== value) onCommit(quantity);
  }

  return (
    <input
      type="number"
      inputMode="numeric"
      min={1}
      max={MAX_LINE_QUANTITY}
      aria-label={`Cantidad de ${name}`}
      value={draft}
      onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 3))}
      onFocus={(event) => event.target.select()}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          setDraft(String(value));
          event.currentTarget.blur();
        }
      }}
      className="h-7 w-11 rounded-md border border-input bg-background text-center text-sm font-medium tabular-nums outline-none [appearance:textfield] focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
    />
  );
}

// One square per unit of the line: green with the % = with discount, white
// = full price. Tap to put it on or take it off. Past 10 units, a small
// − n + instead.
function DiscountSquares({
  name,
  paid,
  discounted,
  percent,
  onToggle,
}: {
  name: string;
  paid: number;
  discounted: number;
  percent: number;
  onToggle: (add: boolean) => void;
}) {
  if (paid <= 0) return null;
  if (paid > 10) {
    return (
      <div className="my-1 flex items-center gap-1 text-[11px]">
        <span className="text-muted-foreground">Con descuento:</span>
        <button
          type="button"
          aria-label={`Quitar el descuento a una unidad de ${name}`}
          disabled={discounted === 0}
          onClick={() => onToggle(false)}
          className="size-5 rounded border text-xs disabled:opacity-40"
        >
          −
        </button>
        <span className="w-4 text-center font-semibold tabular-nums">{discounted}</span>
        <button
          type="button"
          aria-label={`Poner el descuento a una unidad de ${name}`}
          disabled={discounted >= paid}
          onClick={() => onToggle(true)}
          className="size-5 rounded border text-xs disabled:opacity-40"
        >
          +
        </button>
      </div>
    );
  }
  return (
    <div role="group" aria-label={`Unidades de ${name} con descuento`} className="my-1 flex flex-wrap gap-1">
      {Array.from({ length: paid }, (_, unit) => {
        const on = unit < discounted;
        return (
          <button
            key={unit}
            type="button"
            aria-pressed={on}
            aria-label={`${on ? "Quitar" : "Poner"} el descuento a la unidad ${unit + 1} de ${name}`}
            onClick={() => onToggle(!on)}
            className={cn(
              "flex h-[18px] min-w-[18px] items-center justify-center rounded px-0.5 text-[9px] font-bold tabular-nums transition-colors",
              on
                ? "bg-emerald-500 text-white hover:bg-emerald-600"
                : "border border-dashed border-muted-foreground/40 bg-background text-transparent hover:border-emerald-500",
            )}
          >
            {on ? `${percent}%` : "·"}
          </button>
        );
      })}
    </div>
  );
}

// The identified worker in two short lines, so the basket keeps its room:
// name, points (and "usar" when they can pay with them) and ✕; then the
// percentage as a small menu and how the discount stands in a few words.
// Notices (daily limit, birthday) show only when they apply.
function WorkerStrip({
  worker,
  onRemove,
  options,
  promo,
  onSelectPromo,
  discountBlocked,
  empty,
  tickets,
  belowMinimum,
  notice,
  gift,
  points,
  redeemed,
  onRedeem,
  onCancelRedeem,
}: {
  worker: AppliedWorker;
  onRemove: () => void;
  options: PromoOption[];
  promo: PromoOption | null;
  onSelectPromo: (promo: PromoOption | null) => void;
  discountBlocked: boolean;
  empty: boolean;
  tickets: { total: number; used: number } | null;
  belowMinimum: { have: number; need: number } | null;
  notice: string | null;
  gift: { maxAmount: number } | null;
  points: NonNullable<React.ComponentProps<typeof CartPanel>["points"]> | null;
  redeemed: boolean;
  onRedeem: () => void;
  onCancelRedeem: () => void;
}) {
  const status = discountBlocked
    ? null
    : belowMinimum
      ? `🎟️ lleva ${belowMinimum.have} de ${belowMinimum.need} · ${
          belowMinimum.need - belowMinimum.have === 1 ? "falta 1" : `faltan ${belowMinimum.need - belowMinimum.have}`
        }`
      : tickets && tickets.used > 0
        ? `🎟️ ${tickets.used} de ${tickets.total} en uso`
        : null;

  return (
    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-sm">
      <div className="flex items-center gap-2">
        <BadgePercentIcon className="size-4 shrink-0 text-emerald-600" aria-hidden />
        <p className="min-w-0 flex-1 truncate font-semibold" title={`${worker.fullName} · ${worker.company}`}>
          {worker.fullName}
        </p>
        {points && (
          <span className="flex shrink-0 items-center gap-1 text-xs">
            <SparklesIcon className="size-3.5 text-brand-orange" aria-hidden />
            <strong className="tabular-nums">{Math.max(0, points.balance)}</strong> pts
            <PointsInfo rules={points.rules} side="top" />
          </span>
        )}
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Quitar trabajador de esta venta"
          onClick={onRemove}
        >
          <XIcon />
        </Button>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 pl-6 text-xs">
        {options.length === 0 ? (
          <span className="text-muted-foreground">Sin descuentos configurados</span>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={discountBlocked || empty}
              aria-label={promo ? `Descuento ${promo.percent}%. Cambiar` : "Elegir descuento"}
              className={cn(
                "inline-flex h-6 items-center gap-0.5 rounded-full px-2 font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50",
                promo
                  ? "bg-emerald-600 text-white"
                  : "border border-dashed border-emerald-600/60 text-emerald-700 dark:text-emerald-300",
              )}
            >
              {promo ? `${promo.percent}%` : "Elegir %"}
              <ChevronDownIcon className="size-3" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-52">
              <div className="px-2 py-1.5 text-xs text-muted-foreground">Descuento para el trabajador</div>
              {options.map((option) => (
                <DropdownMenuItem key={option.id} onClick={() => onSelectPromo(option)}>
                  <span className="w-10 font-semibold tabular-nums">{option.percent}%</span>
                  <span className="flex-1 truncate text-muted-foreground">{option.name}</span>
                  {option.id === promo?.id && <CheckIcon className="size-4" aria-hidden />}
                </DropdownMenuItem>
              ))}
              {promo && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => onSelectPromo(null)}>Sin descuento</DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {status && <span className="text-muted-foreground">{status}</span>}
        {points &&
          (redeemed ? (
            <button type="button" onClick={onCancelRedeem} className="ml-auto font-medium text-brand-orange underline-offset-2 hover:underline">
              no usar puntos
            </button>
          ) : points.redeemableSoles > 0 ? (
            <button
              type="button"
              disabled={empty}
              onClick={onRedeem}
              className="ml-auto font-medium text-brand-orange underline-offset-2 hover:underline disabled:opacity-50"
            >
              usar −{formatSoles(points.redeemableSoles)}
            </button>
          ) : null)}
      </div>

      {(notice || gift) && (
        <p className="mt-1 pl-6 text-xs">
          {notice && <span className="text-amber-800 dark:text-amber-300">{notice}</span>}
          {gift && (
            <span className="text-brand-orange">
              {notice ? " · " : ""}🎂 Cumpleaños: toca 🎂 en un producto de hasta {formatSoles(gift.maxAmount)}
            </span>
          )}
        </p>
      )}
    </div>
  );
}
