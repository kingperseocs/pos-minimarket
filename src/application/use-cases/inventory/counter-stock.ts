import { z } from "zod";
import type { CounterStock } from "@/domain/entities/inventory";
import type { CounterRepository } from "@/domain/repositories/counter-repository";
import { counterSuggestion } from "@/domain/services/counter-stock";

export interface CounterItem extends CounterStock {
  backroom: number;
  // Units to bring from the backroom now (0 = nothing to do).
  suggested: number;
}

// The counter (mostrador) of the kiosk: each product split into counter and
// backroom, and what to bring out (under its minimum with stock behind).
export async function getCounterOverviewUseCase(repo: CounterRepository) {
  const stock = await repo.listStock();
  const items: CounterItem[] = stock.map((s) => {
    const backroom = Math.max(s.total, 0) - s.counter;
    return {
      ...s,
      backroom,
      suggested: counterSuggestion({ counter: s.counter, backroom, min: s.counterMin }),
    };
  });
  // Everything waiting in the backroom (what arrived from Almacén-Home):
  // what is under its minimum first (an empty counter before all), then
  // the rest by name. The cashier decides how much of each goes out.
  const inBackroom = items
    .filter((item) => item.backroom > 0)
    .sort(
      (a, b) =>
        Number(b.suggested > 0) - Number(a.suggested > 0) ||
        Number(b.counter <= 0) - Number(a.counter <= 0) ||
        a.productName.localeCompare(b.productName, "es"),
    );
  return { items, inBackroom, toRestock: items.filter((item) => item.suggested > 0) };
}

const moveSchema = z.object({
  lines: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        // Positive: backroom → counter; negative: back to the backroom.
        delta: z.coerce.number().int().refine((n) => n !== 0, "Indica cuántas unidades mueves"),
      }),
    )
    .min(1, "Marca al menos un producto")
    .max(200),
  note: z.string().trim().max(200).optional(),
});

// The cashier moves units between the backroom and the counter, product by
// product: one that can't move (another till sold it meanwhile) doesn't stop
// the rest. Returns what failed, with why.
export async function moveCounterUseCase(repo: CounterRepository, input: unknown, actorId: number) {
  const data = moveSchema.parse(input);
  const failed: { productId: number; error: string }[] = [];
  let moved = 0;
  for (const line of data.lines) {
    try {
      await repo.move({ productId: line.productId, delta: line.delta, actorId, note: data.note || null });
      moved++;
    } catch (error) {
      failed.push({ productId: line.productId, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { moved, failed };
}
