"use client";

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
  onSelect,
}: {
  products: P[];
  // Units left on the shelf (cart counted) and how it stands.
  stockOf?: Map<number, { units: number; state: StockState }>;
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
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {products.map((product) => {
        const stock = stockOf?.get(product.id);
        const state = stock?.state ?? "ok";
        // Nothing left on the shelf (the basket already holds the rest):
        // shown greyed out so the cashier knows why, but it can't be added.
        const soldOut = stock !== undefined && stock.units <= 0;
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
              "relative select-none gap-2 overflow-hidden p-2",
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
                  <span className="w-[140%] -rotate-12 bg-rose-100/95 py-1.5 text-center text-sm font-bold tracking-[0.2em] text-rose-800 shadow-sm ring-1 ring-rose-200 dark:bg-rose-950/90 dark:text-rose-200 dark:ring-rose-400/30">
                    SIN STOCK
                  </span>
                </div>
              ) : (
                stock && (
                  <StockBadge
                    state={state}
                    units={Math.max(stock.units, 0)}
                    className="absolute top-1.5 right-1.5 shadow-sm"
                  />
                )
              )}
            </div>
            <div className={cn("px-1 pb-1", soldOut && "opacity-60")}>
              <p className="font-medium leading-tight">{product.name}</p>
              <p className={cn("mt-1 font-semibold", soldOut ? "text-muted-foreground" : "text-brand-blue")}>
                {formatSoles(product.priceSale)}
              </p>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
