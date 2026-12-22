import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { arrivalsToday, sortForPicker } from "./supplier-arrivals";

const suppliers = [
  { id: 1, name: "Gloria", deliveryDays: [2, 4] },
  { id: 2, name: "backus", deliveryDays: [6] },
  { id: 3, name: "AJE", deliveryDays: [] },
  { id: 4, name: "Coca-Cola", deliveryDays: [4] },
];

describe("arrivalsToday", () => {
  it("keeps the suppliers that deliver on that weekday, A–Z", () => {
    assert.deepEqual(arrivalsToday(suppliers, 4).map((s) => s.id), [4, 1]);
  });

  it("is empty when nobody delivers that day", () => {
    assert.deepEqual(arrivalsToday(suppliers, 0), []);
  });
});

describe("sortForPicker", () => {
  it("puts open receptions first, then A–Z ignoring case", () => {
    assert.deepEqual(sortForPicker(suppliers, [1]).map((s) => s.id), [1, 3, 2, 4]);
  });

  it("does not mutate the input", () => {
    const copy = [...suppliers];
    sortForPicker(suppliers, []);
    assert.deepEqual(suppliers, copy);
  });
});
