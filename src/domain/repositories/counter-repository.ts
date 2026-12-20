import type { CounterMovement, CounterStock } from "../entities/inventory";

// The kiosk's counter (mostrador): what is on display, the cashier moving
// units between it and the backroom, and its kardex.
export interface CounterRepository {
  // Products at the kiosk (active, with stock or a history), counter and total.
  listStock(): Promise<CounterStock[]>;
  // Moves `delta` units (positive: backroom → counter; negative: back) and
  // returns the counter after it. Refuses what the place doesn't hold.
  move(input: { productId: number; delta: number; actorId: number; note: string | null }): Promise<number>;
  // Newest first; one product's, or all of them.
  kardex(input: { productId?: number; limit: number }): Promise<CounterMovement[]>;
}
