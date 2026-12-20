import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CounterStock } from "@/domain/entities/inventory";
import type { CounterRepository } from "@/domain/repositories/counter-repository";
import { getCounterOverviewUseCase, moveCounterUseCase } from "./counter-stock";

function stock(over: Partial<CounterStock>): CounterStock {
  return {
    productId: 1,
    productName: "Galletas Soda",
    categoryName: "Galletas",
    barcode: null,
    total: 20,
    counter: 5,
    counterMin: 5,
    ...over,
  };
}

describe("getCounterOverviewUseCase", () => {
  it("splits counter and backroom and lists what to bring out", async () => {
    const repo = {
      listStock: async () => [
        stock({ productId: 1, counter: 5 }),
        stock({ productId: 2, counter: 1, total: 20 }),
        stock({ productId: 3, counter: 0, total: 0 }),
      ],
    } as unknown as CounterRepository;
    const { items, toRestock } = await getCounterOverviewUseCase(repo);
    assert.equal(items[0].backroom, 15);
    assert.deepEqual(
      toRestock.map((i) => [i.productId, i.suggested]),
      [[2, 9]],
    );
  });
});

describe("getCounterOverviewUseCase inBackroom", () => {
  it("lists all that waits in the backroom, the ones to restock first", async () => {
    const repo = {
      listStock: async () => [
        stock({ productId: 1, productName: "Agua", counter: 10, total: 30 }),
        stock({ productId: 2, productName: "Cola", counter: 2, total: 20 }),
        stock({ productId: 3, productName: "Bebida", counter: 0, total: 12 }),
        stock({ productId: 4, productName: "Chicle", counter: 8, total: 8 }),
      ],
    } as unknown as CounterRepository;
    const { inBackroom } = await getCounterOverviewUseCase(repo);
    assert.deepEqual(
      inBackroom.map((i) => i.productId),
      [3, 2, 1],
    );
  });
});

describe("moveCounterUseCase", () => {
  it("moves each line and reports the ones that could not move", async () => {
    const moves: { productId: number; delta: number }[] = [];
    const repo = {
      move: async ({ productId, delta }: { productId: number; delta: number }) => {
        if (productId === 2) throw new Error("En el depósito solo hay 3");
        moves.push({ productId, delta });
        return 5;
      },
    } as unknown as CounterRepository;
    const result = await moveCounterUseCase(
      repo,
      { lines: [{ productId: 1, delta: 5 }, { productId: 2, delta: 4 }] },
      9,
    );
    assert.deepEqual(moves, [{ productId: 1, delta: 5 }]);
    assert.deepEqual(result, { moved: 1, failed: [{ productId: 2, error: "En el depósito solo hay 3" }] });
  });

  it("refuses an empty move", async () => {
    const repo = {} as CounterRepository;
    await assert.rejects(moveCounterUseCase(repo, { lines: [] }, 9));
    await assert.rejects(moveCounterUseCase(repo, { lines: [{ productId: 1, delta: 0 }] }, 9));
  });
});
