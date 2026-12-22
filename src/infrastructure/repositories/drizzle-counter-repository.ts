import { and, asc, desc, eq, ne, or } from "drizzle-orm";
import type { CounterMovement, CounterStock } from "@/domain/entities/inventory";
import { ValidationError } from "@/domain/errors";
import type { CounterRepository } from "@/domain/repositories/counter-repository";
import { counterMoveError, effectiveCounterMin } from "@/domain/services/counter-stock";
import { db } from "@/infrastructure/db/client";
import {
  categories,
  counterMovements,
  locations,
  products,
  stockLevels,
  users,
} from "@/infrastructure/db/schema";

async function kioskId(): Promise<number> {
  const [row] = await db
    .select({ id: locations.id })
    .from(locations)
    .where(and(eq(locations.kind, "store"), eq(locations.isActive, true)))
    .orderBy(asc(locations.createdAt))
    .limit(1);
  if (!row) throw new ValidationError("Corpac-Hco no está configurado");
  return row.id;
}

export class DrizzleCounterRepository implements CounterRepository {
  async listStock(): Promise<CounterStock[]> {
    const storeId = await kioskId();
    const rows = await db
      .select({
        productId: products.id,
        productName: products.name,
        categoryName: categories.name,
        barcode: products.barcode,
        total: stockLevels.quantity,
        counter: stockLevels.counterQuantity,
        productMin: products.counterMin,
        categoryMin: categories.counterMin,
      })
      .from(stockLevels)
      .innerJoin(products, eq(products.id, stockLevels.productId))
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(
        and(
          eq(stockLevels.locationId, storeId),
          eq(products.isActive, true),
          or(ne(stockLevels.quantity, 0), ne(stockLevels.counterQuantity, 0)),
        ),
      )
      .orderBy(asc(products.name));
    return rows.map(({ productMin, categoryMin, ...row }) => ({
      ...row,
      counterMin: effectiveCounterMin(productMin, categoryMin),
    }));
  }

  async move(input: { productId: number; delta: number; actorId: number; note: string | null }) {
    const storeId = await kioskId();
    return db.transaction(async (tx) => {
      const key = and(eq(stockLevels.productId, input.productId), eq(stockLevels.locationId, storeId));
      // Locked: a sale syncing meanwhile waits and sees the new counter.
      const [level] = await tx
        .select({ total: stockLevels.quantity, counter: stockLevels.counterQuantity })
        .from(stockLevels)
        .where(key)
        .for("update");
      const error = counterMoveError({
        delta: input.delta,
        counter: level?.counter ?? 0,
        total: level?.total ?? 0,
      });
      if (error) throw new ValidationError(error);
      const counter = level.counter + input.delta;
      await tx.update(stockLevels).set({ counterQuantity: counter, updatedAt: new Date() }).where(key);
      await tx.insert(counterMovements).values({
        productId: input.productId,
        locationId: storeId,
        type: input.delta > 0 ? "to_counter" : "to_backroom",
        qtyDelta: input.delta,
        balanceAfter: counter,
        note: input.note,
        actorId: input.actorId,
        occurredAt: new Date(),
      });
      return counter;
    });
  }

  async kardex(input: { productId?: number; limit: number }): Promise<CounterMovement[]> {
    const rows = await db
      .select({
        id: counterMovements.id,
        productId: counterMovements.productId,
        productName: products.name,
        type: counterMovements.type,
        qtyDelta: counterMovements.qtyDelta,
        balanceAfter: counterMovements.balanceAfter,
        note: counterMovements.note,
        actorName: users.name,
        occurredAt: counterMovements.occurredAt,
      })
      .from(counterMovements)
      .innerJoin(products, eq(products.id, counterMovements.productId))
      .leftJoin(users, eq(users.id, counterMovements.actorId))
      .where(input.productId === undefined ? undefined : eq(counterMovements.productId, input.productId))
      .orderBy(desc(counterMovements.occurredAt), desc(counterMovements.id))
      .limit(input.limit);
    return rows;
  }
}
