import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { requestGaps, restockSuggestions, sortRequests, suggestTransferUnits } from "./transfer-request";

describe("suggestTransferUnits", () => {
  it("fills up to twice the minimum, with what the Almacén has", () => {
    assert.equal(suggestTransferUnits(3, 10, 100), 17);
    assert.equal(suggestTransferUnits(0, 10, 8), 8);
    assert.equal(suggestTransferUnits(-2, 5, 50), 10);
  });

  it("asks nothing above the minimum, without levels or without stock", () => {
    assert.equal(suggestTransferUnits(11, 10, 100), 0);
    assert.equal(suggestTransferUnits(0, 0, 100), 0);
    assert.equal(suggestTransferUnits(0, 10, 0), 0);
  });
});

describe("requestGaps", () => {
  it("lists what was sent short or not at all", () => {
    const gaps = requestGaps(
      [
        { productId: 1, productName: "Gaseosa", units: 12 },
        { productId: 2, productName: "Agua", units: 30 },
        { productId: 3, productName: "Galletas", units: 5 },
      ],
      [
        { productId: 1, units: 10 },
        { productId: 2, units: 30 },
      ],
    );
    assert.deepEqual(gaps, [
      { productName: "Gaseosa", requested: 12, sent: 10 },
      { productName: "Galletas", requested: 5, sent: 0 },
    ]);
  });
});

describe("restockSuggestions", () => {
  const alerts = [
    { productId: 1, productName: "Agua", state: "out" as const, units: 0, minStock: 10 },
    { productId: 2, productName: "Galletas", state: "low" as const, units: 4, minStock: 5 },
    { productId: 3, productName: "Inka Kola", state: "critical" as const, units: 1, minStock: 6 },
    { productId: 4, productName: "Coca Cola", state: "out" as const, units: 0, minStock: 6 },
  ];
  const items = restockSuggestions({
    alerts,
    available: new Map([
      [1, 50],
      [3, 20],
      [4, 20],
    ]),
    pendingRequests: [{ id: 12, lines: [{ productId: 3 }] }],
    inTransit: [{ id: 34, lines: [{ productId: 4 }] }],
  });

  it("suggests enough to reach twice the minimum", () => {
    assert.equal(items[0].suggested, 20);
    assert.equal(items[0].blocked, null);
  });

  it("blocks what the Almacén lacks, was already asked for or is on its way", () => {
    assert.deepEqual(items[1].blocked, { kind: "no_stock" });
    assert.deepEqual(items[2].blocked, { kind: "requested", requestId: 12 });
    assert.deepEqual(items[3].blocked, { kind: "in_transit", transferId: 34 });
    assert.ok(items.slice(1).every((item) => item.suggested === 0));
  });
});

describe("sortRequests", () => {
  it("puts high priority first, then the oldest", () => {
    const at = (h: number) => new Date(`2026-12-13T${String(h).padStart(2, "0")}:00:00Z`);
    const sorted = sortRequests([
      { id: 1, priority: "low" as const, createdAt: at(8) },
      { id: 2, priority: "medium" as const, createdAt: at(10) },
      { id: 3, priority: "high" as const, createdAt: at(12) },
      { id: 4, priority: "medium" as const, createdAt: at(9) },
    ]);
    assert.deepEqual(sorted.map((r) => r.id), [3, 4, 2, 1]);
  });
});
