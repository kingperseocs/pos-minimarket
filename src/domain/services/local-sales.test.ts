import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type LocalSale, unitsSoldOutsideCatalog } from "./local-sales";

const sale = (id: string, syncedAt: number | null, quantity = 1): LocalSale => ({
  id,
  items: [{ productId: 35, quantity }],
  syncedAt,
});

describe("unitsSoldOutsideCatalog", () => {
  it("subtracts a sale still queued (offline)", () => {
    assert.equal(unitsSoldOutsideCatalog([sale("a", null, 3)], 1000).get(35), 3);
  });

  it("subtracts a sale synced after the snapshot", () => {
    assert.equal(unitsSoldOutsideCatalog([sale("a", 2000)], 1000).get(35), 1);
  });

  it("does not subtract twice a sale the snapshot already includes", () => {
    assert.equal(unitsSoldOutsideCatalog([sale("a", 500)], 1000).get(35), undefined);
  });

  it("adds up several sales of the same product", () => {
    assert.equal(unitsSoldOutsideCatalog([sale("a", null, 1), sale("b", 2000, 3)], 1000).get(35), 4);
  });
});
