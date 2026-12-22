import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  counterAfterMovement,
  counterMoveError,
  counterSuggestion,
  effectiveCounterMin,
} from "./counter-stock";

describe("counterAfterMovement", () => {
  it("a sale takes from the counter first, the rest from the backroom", () => {
    assert.deepEqual(counterAfterMovement({ type: "sale", counter: 5, qtyDelta: -2, total: 18 }), {
      counter: 3,
      type: "sale",
    });
    // 6 sold with 5 on the counter: the counter empties, 1 came from the backroom.
    assert.deepEqual(counterAfterMovement({ type: "sale", counter: 5, qtyDelta: -6, total: 14 }), {
      counter: 0,
      type: "sale",
    });
  });

  it("a voided sale goes back to the counter", () => {
    assert.deepEqual(counterAfterMovement({ type: "sale_void", counter: 3, qtyDelta: 2, total: 20 }), {
      counter: 5,
      type: "sale_void",
    });
  });

  it("what arrives from Almacén-Home goes to the backroom", () => {
    assert.equal(counterAfterMovement({ type: "transfer_in", counter: 5, qtyDelta: 20, total: 40 }), null);
  });

  it("a count, waste or return under the counter trims it", () => {
    assert.deepEqual(counterAfterMovement({ type: "count_adjustment", counter: 5, qtyDelta: -17, total: 3 }), {
      counter: 3,
      type: "adjustment",
    });
    assert.equal(counterAfterMovement({ type: "waste", counter: 5, qtyDelta: -1, total: 19 }), null);
    assert.deepEqual(counterAfterMovement({ type: "waste", counter: 2, qtyDelta: -5, total: -1 }), {
      counter: 0,
      type: "adjustment",
    });
  });
});

describe("counterMoveError", () => {
  it("puts out only what the backroom holds", () => {
    assert.equal(counterMoveError({ delta: 15, counter: 5, total: 20 }), null);
    assert.match(counterMoveError({ delta: 16, counter: 5, total: 20 }) ?? "", /En el depósito solo hay 15/);
  });

  it("takes back only what the counter holds", () => {
    assert.equal(counterMoveError({ delta: -5, counter: 5, total: 20 }), null);
    assert.match(counterMoveError({ delta: -6, counter: 5, total: 20 }) ?? "", /En el mostrador solo hay 5/);
  });

  it("needs a whole number other than zero", () => {
    assert.notEqual(counterMoveError({ delta: 0, counter: 5, total: 20 }), null);
    assert.notEqual(counterMoveError({ delta: 1.5, counter: 5, total: 20 }), null);
  });
});

describe("counter minimum and suggestion", () => {
  it("the product's minimum wins over the category's; 1 when none", () => {
    assert.equal(effectiveCounterMin(4, 10), 4);
    assert.equal(effectiveCounterMin(null, 10), 10);
    assert.equal(effectiveCounterMin(null, null), 1);
  });

  it("suggests filling up to twice the minimum, with what the backroom holds", () => {
    assert.equal(counterSuggestion({ counter: 2, backroom: 15, min: 5 }), 8);
    assert.equal(counterSuggestion({ counter: 2, backroom: 3, min: 5 }), 3);
    assert.equal(counterSuggestion({ counter: 5, backroom: 15, min: 5 }), 0, "at its minimum: nothing to do");
    assert.equal(counterSuggestion({ counter: 0, backroom: 0, min: 5 }), 0, "nothing in the backroom");
  });
});
