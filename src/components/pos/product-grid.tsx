"use client";

import { PlusIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { STOCK_TONE, StockBadge } from "@/components/stock-state";
import { STOCK_STATE_LABELS, type StockState } from "@/domain/services/stock-alert";
import { formatSoles } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ProductImagePlaceholder } from "./product-image-placeholder";

type Product = {
  id: number;
  name: string;
  priceSale: number;
  imageUrl?: string | null;
};

export function ProductGrid<P extends Product>({
  products,
  stockOf,
  quantityInCart,
  onSelect,
}: {
  products: P[];
  // Units left on the shelf (cart counted) and how it stands.
  stockOf?: Map<number, { units: number; state: StockState }>;
  // Units of each product already in the basket (shown on phones, where the
  // basket is folded away).
  quantityInCart?: ReadonlyMap<number, number>;
  onSelect: (product: P) => void;
}) {
  if (products.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No se encontraron productos.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2 min-[340px]:grid-cols-3 sm:grid-cols-4 md:gap-3">
      {products.map((product) => {
        const stock = stockOf?.get(product.id);
        const state = stock?.state ?? "ok";
        // Nothing left on the shelf (the basket already holds the rest):
        // shown greyed out so the cashier knows why, but it can't be added.
        const soldOut = stock !== undefined && stock.units <= 0;
        const inCart = quantityInCart?.get(product.id) ?? 0;
        return (
          <Card
            key={product.id}
            role="button"
            tabIndex={soldOut ? -1 : 0}
            aria-disabled={soldOut || undefined}
            onClick={soldOut ? undefined : () => onSelect(product)}
            onKeyDown={
              soldOut
                ? undefined
                : (e) => {
                    if (e.key === "Enter" || e.key === " ") onSelect(product);
                  }
            }
            aria-label={
              soldOut
                ? `${product.name}: sin stock en Corpac-Hco`
                : state === "ok"
                  ? undefined
                  : `${product.name}, ${formatSoles(product.priceSale)}. ${STOCK_STATE_LABELS[state]}: quedan ${Math.max(stock?.units ?? 0, 0)}`
            }
            title={soldOut ? "Sin stock en Corpac-Hco: pide un traslado a Almacén-Home" : undefined}
            className={cn(
              "relative gap-1.5 overflow-hidden p-1.5 select-none md:gap-2 md:p-2",
              soldOut
                ? "cursor-not-allowed bg-muted/50"
                : cn("cursor-pointer transition-transform active:scale-95", STOCK_TONE[state].ring),
            )}
          >
            <div className="relative">
              <div className={cn(soldOut && "opacity-50 grayscale")}>
                <ProductImagePlaceholder src={product.imageUrl} alt={product.name} />
              </div>
              {soldOut ? (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden rounded-lg">
                  <span className="w-[140%] -rotate-12 bg-rose-100/95 py-1.5 text-center text-[10px] font-bold tracking-widest md:text-sm md:tracking-[0.2em] text-rose-800 shadow-sm ring-1 ring-rose-200 dark:bg-rose-950/90 dark:text-rose-200 dark:ring-rose-400/30">
                    SIN STOCK
                  </span>
                </div>
              ) : (
                stock && (
                  <StockBadge
                    state={state}
                    units={Math.max(stock.units, 0)}
                    className="absolute top-1 right-1 px-1.5 text-[10px] shadow-sm md:top-1.5 md:right-1.5 md:px-2 md:text-xs"
                  />
                )
              )}
            </div>
            <div className={cn("flex flex-1 flex-col px-0.5 pb-0.5 md:px-1 md:pb-1", soldOut && "opacity-60")}>
              <p className="line-clamp-2 text-xs leading-tight font-medium md:line-clamp-none md:text-sm">{product.name}</p>
              <p className={cn("mt-auto pt-1 text-sm font-bold md:mt-0 md:font-semibold", soldOut ? "text-muted-foreground" : "text-brand-blue")}>
                {formatSoles(product.priceSale)}
              </p>
              {/* The whole card is the button; this says so on a phone. */}
              {!soldOut && (
                <span
                  aria-hidden
                  className={cn(
                    "mt-1.5 flex h-8 items-center justify-center gap-1 rounded-lg text-xs font-bold tabular-nums md:hidden",
                    inCart > 0
                      ? "bg-emerald-600 text-white"
                      : "bg-primary text-primary-foreground",
                  )}
                >
                  <PlusIcon className="size-3.5" />
                  {inCart > 0 ? `${inCart} en cesta` : "Añadir"}
                </span>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
