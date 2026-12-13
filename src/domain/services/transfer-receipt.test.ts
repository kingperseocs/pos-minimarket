import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkTransferReceipt, lotsReceived } from "./transfer-receipt";

const dispatched = [
  { itemId: 1, units: 15, productName: "Agua San Luis" },
  { itemId: 2, units: 12, productName: "Gaseosa" },
];

describe("checkTransferReceipt", () => {
  it("is received when everything arrived", () => {
    const result = checkTransferReceipt(dispatched, [
      { itemId: 1, receivedUnits: 15, reason: null },
      { itemId: 2, receivedUnits: 12, reason: "lost" },
    ]);
    assert.equal(result.status, "received");
    // A reason without a shortage is dropped.
    assert.equal(result.lines[1].reason, null);
  });

  it("is received with shortage when units are missing", () => {
    const result = checkTransferReceipt(dispatched, [
      { itemId: 1, receivedUnits: 14, reason: "lost" },
      { itemId: 2, receivedUnits: 12, reason: null },
    ]);
    assert.equal(result.status, "received_with_shortage");
  });

  it("asks why units are missing", () => {
    assert.throws(
      () =>
        checkTransferReceipt(dispatched, [
          { itemId: 1, receivedUnits: 14, reason: null },
          { itemId: 2, receivedUnits: 12, reason: null },
        ]),
      /por qué faltan/,
    );
  });

  it("never receives more than was sent", () => {
    assert.throws(
      () =>
        checkTransferReceipt(dispatched, [
          { itemId: 1, receivedUnits: 16, reason: null },
          { itemId: 2, receivedUnits: 12, reason: null },
        ]),
      /no se puede recibir más/,
    );
  });

  it("needs every line counted, once, and only this transfer's", () => {
    assert.throws(
      () => checkTransferReceipt(dispatched, [{ itemId: 1, receivedUnits: 15, reason: null }]),
      /Falta contar Gaseosa/,
    );
    assert.throws(
      () =>
        checkTransferReceipt(dispatched, [
          { itemId: 1, receivedUnits: 15, reason: null },
          { itemId: 1, receivedUnits: 15, reason: null },
        ]),
      /dos veces/,
    );
    assert.throws(
      () =>
        checkTransferReceipt(dispatched, [
          { itemId: 1, receivedUnits: 15, reason: null },
          { itemId: 2, receivedUnits: 12, reason: null },
          { itemId: 9, receivedUnits: 1, reason: null },
        ]),
      /no es de este traslado/,
    );
  });
});

describe("lotsReceived", () => {
  const lots = [
    { expiresAt: "2027-01-10", quantity: 10 },
    { expiresAt: "2027-03-01", quantity: 5 },
  ];

  it("keeps every lot when nothing is missing", () => {
    assert.deepEqual(lotsReceived(lots, 0), lots);
  });

  it("takes the missing units off the lot that expires last", () => {
    assert.deepEqual(lotsReceived(lots, 1), [
      { expiresAt: "2027-01-10", quantity: 10 },
      { expiresAt: "2027-03-01", quantity: 4 },
    ]);
    assert.deepEqual(lotsReceived(lots, 7), [{ expiresAt: "2027-01-10", quantity: 8 }]);
  });
});
