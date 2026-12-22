// The kiosk's counter (mostrador): of the units at Corpac-Hco, those on
// display, the only ones the till sells. The rest waits in the backroom
// (depósito). Pure rules; the ledger applies them to every stock movement.

import type { CounterMovementType, StockMovementType } from "../entities/inventory";

// Without a minimum of its own or of its category, the cashier is told only
// when the counter runs out.
export const DEFAULT_COUNTER_MIN = 1;

// What a stock movement at the kiosk does to its counter. null = nothing.
// - A sale takes from the counter first; past it, the units came from the
//   backroom (a sale is never refused: it may have been made offline).
// - A voided sale goes back to the counter.
// - Anything else (goods from Almacén-Home, counts, waste, returns) leaves
//   the counter alone, unless the total drops under it: then it is trimmed.
export function counterAfterMovement(input: {
  type: StockMovementType;
  counter: number;
  qtyDelta: number;
  // The kiosk's total right after the movement.
  total: number;
}): { counter: number; type: CounterMovementType } | null {
  const moved =
    input.type === "sale" || input.type === "sale_void" ? input.counter + input.qtyDelta : input.counter;
  const counter = Math.min(Math.max(moved, 0), Math.max(input.total, 0));
  if (counter === input.counter) return null;
  const type: CounterMovementType =
    input.type === "sale" || input.type === "sale_void" ? input.type : "adjustment";
  return { counter, type };
}

// Why the cashier can't move `delta` units (positive: backroom → counter,
// negative: back to the backroom). null when they can.
export function counterMoveError(input: { delta: number; counter: number; total: number }): string | null {
  const { delta, counter, total } = input;
  if (!Number.isInteger(delta) || delta === 0) return "Indica cuántas unidades mueves";
  const backroom = Math.max(total, 0) - counter;
  if (delta > backroom) {
    return backroom <= 0 ? "No hay nada en el depósito" : `En el depósito solo hay ${backroom}`;
  }
  if (-delta > counter) {
    return counter <= 0 ? "No hay nada en el mostrador" : `En el mostrador solo hay ${counter}`;
  }
  return null;
}

export function effectiveCounterMin(productMin: number | null, categoryMin: number | null): number {
  return productMin ?? categoryMin ?? DEFAULT_COUNTER_MIN;
}

// How many to bring from the backroom: up to twice the minimum (⚠️ assumed,
// the cashier adjusts it), with what the backroom holds. 0 while the counter
// holds its minimum.
export function counterSuggestion(input: { counter: number; backroom: number; min: number }): number {
  const { counter, backroom, min } = input;
  if (counter >= min || backroom <= 0) return 0;
  return Math.min(backroom, Math.max(min * 2, 1) - counter);
}
