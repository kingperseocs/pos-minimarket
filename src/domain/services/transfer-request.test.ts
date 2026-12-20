import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  mergeRequestLines,
  requestGaps,
  requestIdsText,
  requestLineText,
  restockSuggestions,
  restockTransferLines,
  sortRequests,
  suggestPresentation,
  suggestTransferUnits,
} from "./transfer-request";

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

describe("suggestPresentation", () => {
  const packs = [
    { id: 1, unitsTotal: 6 }, // Paquete
    { id: 2, unitsTotal: 24 }, // Caja
  ];

  it("says the suggestion in the biggest pack that fits whole", () => {
    assert.deepEqual(suggestPresentation(48, 100, packs), { presentationId: 2, quantity: 2 });
    assert.deepEqual(suggestPresentation(20, 100, packs), { presentationId: 1, quantity: 3 });
  });

  it("never asks more packs than the Almacén holds", () => {
    assert.deepEqual(suggestPresentation(48, 30, packs), { presentationId: 2, quantity: 1 });
  });

  it("stays in units when no pack fits", () => {
    assert.deepEqual(suggestPresentation(4, 100, packs), { presentationId: null, quantity: 4 });
    assert.deepEqual(suggestPresentation(10, 100, []), { presentationId: null, quantity: 10 });
    assert.deepEqual(suggestPresentation(10, 3, packs), { presentationId: null, quantity: 3 });
  });
});

describe("requestLineText", () => {
  it("tells the pack and its units, or just the units", () => {
    assert.equal(requestLineText({ units: 48, presentationName: "Caja", quantity: 2 }), "2 Cajas (48 unds)");
    assert.equal(requestLineText({ units: 6, presentationName: "Paquete x6", quantity: 1 }), "1 Paquete (6 unds)");
    assert.equal(requestLineText({ units: 12, presentationName: null, quantity: null }), "12 unds");
  });
});

describe("restockTransferLines", () => {
  const item = (productId: number, state: "low" | "critical" | "out", suggested: number, blocked: null | { kind: "no_stock" } = null) => ({
    productId,
    productName: `P${productId}`,
    state,
    units: 0,
    minStock: 5,
    available: 100,
    suggested,
    blocked,
  });

  it("lists what can be sent, most urgent first, in the Almacén's pack", () => {
    const lines = restockTransferLines(
      [item(1, "low", 4), item(2, "out", 24), item(3, "critical", 0), item(4, "out", 5, { kind: "no_stock" })],
      [
        { id: 1, available: 50, presentations: [] },
        { id: 2, available: 48, presentations: [{ id: 20, unitsTotal: 12 }] },
        { id: 3, available: 10, presentations: [] },
      ],
    );
    assert.deepEqual(lines, [
      { productId: 2, presentationId: 20, quantity: 2 },
      { productId: 1, presentationId: null, quantity: 4 },
    ]);
  });

  it("skips products no longer in the Almacén", () => {
    assert.deepEqual(restockTransferLines([item(9, "out", 3)], []), []);
  });
});

describe("mergeRequestLines", () => {
  const line = (productId: number, units: number, presentationId: number | null = null, quantity: number | null = null) => ({
    productId,
    productName: `P${productId}`,
    units,
    presentationId,
    presentationName: presentationId ? "Caja x12" : null,
    quantity,
  });

  it("adds packs asked in the same pack, units otherwise", () => {
    const merged = mergeRequestLines([
      { lines: [line(1, 12, 10, 1), line(2, 5)] },
      { lines: [line(1, 24, 10, 2)] },
      { lines: [line(2, 12, 20, 1), line(3, 4)] },
    ]);
    assert.deepEqual(merged, [
      line(1, 36, 10, 3),
      { ...line(2, 17), presentationName: null },
      line(3, 4),
    ]);
  });

  it("leaves a single request as it is", () => {
    assert.deepEqual(mergeRequestLines([{ lines: [line(1, 12, 10, 1)] }]), [line(1, 12, 10, 1)]);
  });
});

describe("requestIdsText", () => {
  it("says one or several requests", () => {
    assert.equal(requestIdsText([]), "");
    assert.equal(requestIdsText([4]), "Pedido #4");
    assert.equal(requestIdsText([2, 3, 4]), "Pedidos #2, #3 y #4");
  });
});
