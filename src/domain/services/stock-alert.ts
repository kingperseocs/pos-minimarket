// The stock traffic light: a product's units at one place (the Tienda or the
// Almacén) against its own two levels, the minimum and the critical one.
// Each level is the product's own, else its category's (the critical one,
// else half the minimum). Every screen paints with the same rule and words:
//   ok        more than the minimum       green
//   low       the minimum or less         yellow
//   critical  the critical level or less  orange
//   out       nothing left                red

export type StockState = "ok" | "low" | "critical" | "out";
export type StockPlace = "store" | "warehouse";

export const effectiveMinStock = (productMin: number | null | undefined, categoryMin: number) =>
  productMin ?? categoryMin;

// Half the minimum, when neither the product nor its category sets one.
export const defaultCriticalStock = (min: number) => Math.ceil(Math.max(min, 0) / 2);

// Never above the minimum: "critical" is a deeper "low".
export const effectiveCriticalStock = (
  productCritical: number | null | undefined,
  categoryCritical: number | null | undefined,
  min: number,
) => Math.min(productCritical ?? categoryCritical ?? defaultCriticalStock(min), Math.max(min, 0));

export function stockState(units: number, min: number, critical = defaultCriticalStock(min)): StockState {
  if (units <= 0) return "out";
  if (min <= 0) return "ok";
  if (units <= Math.min(critical, min)) return "critical";
  if (units <= min) return "low";
  return "ok";
}

const RANK: Record<StockState, number> = { ok: 0, low: 1, critical: 2, out: 3 };
export const worstState = (...states: StockState[]) =>
  states.reduce<StockState>((worst, s) => (RANK[s] > RANK[worst] ? s : worst), "ok");
export const isAlert = (state: StockState) => state !== "ok";

export const STOCK_STATE_LABELS: Record<StockState, string> = {
  ok: "Con stock",
  low: "Bajo",
  critical: "Por acabarse",
  out: "Agotado",
};

const unitsText = (n: number) => (n === 1 ? "1 unidad" : `${n} unidades`);

// "Quedan 3 unidades en la Tienda: traslada del Almacén."
export function stockAlertText(state: StockState, place: StockPlace, units: number) {
  const where = place === "store" ? "Corpac-Hco" : "Almacén-Home";
  const action = place === "store" ? "traslada de Almacén-Home" : "pídele al proveedor";
  if (state === "ok") return `Hay ${unitsText(units)} en ${where}.`;
  if (state === "out") {
    return units < 0
      ? `En ${where} figura con ${unitsText(-units)} de menos: cuéntalo y ${action}.`
      : `Se acabó en ${where}: ${action}.`;
  }
  return `${units === 1 ? "Queda" : "Quedan"} ${unitsText(units)} en ${where}: ${action}.`;
}

// A product running low at one place, for the bell and the dashboard.
export interface StockAlert {
  productId: number;
  productName: string;
  categoryName: string;
  place: StockPlace;
  units: number;
  minStock: number;
  criticalStock: number;
  state: Exclude<StockState, "ok">;
}

const PLACE_ORDER: Record<StockPlace, number> = { store: 0, warehouse: 1 };

// Active, counted products whose Tienda or Almacén is at or under the
// minimum. Worst first, then by name.
export function lowStockAlerts(
  stock: {
    productId: number;
    productName: string;
    categoryName: string;
    isActive: boolean;
    trackStock: boolean;
    byLocation: Record<number, number>;
    minStock: number;
    // Missing = half the minimum.
    criticalStock?: number;
  }[],
  places: { storeId?: number; warehouseId?: number },
): StockAlert[] {
  const alerts: StockAlert[] = [];
  for (const s of stock) {
    if (!s.isActive || !s.trackStock) continue;
    for (const [place, id] of [
      ["store", places.storeId],
      ["warehouse", places.warehouseId],
    ] as const) {
      if (id === undefined) continue;
      const units = s.byLocation[id] ?? 0;
      const critical = s.criticalStock ?? defaultCriticalStock(s.minStock);
      const state = stockState(units, s.minStock, critical);
      if (state === "ok") continue;
      alerts.push({
        productId: s.productId,
        productName: s.productName,
        categoryName: s.categoryName,
        place,
        units,
        minStock: s.minStock,
        criticalStock: critical,
        state,
      });
    }
  }
  return alerts.sort(
    (a, b) =>
      PLACE_ORDER[a.place] - PLACE_ORDER[b.place] ||
      RANK[b.state] - RANK[a.state] ||
      a.productName.localeCompare(b.productName, "es"),
  );
}
