import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { effectiveCriticalStock, effectiveMinStock, lowStockAlerts, stockAlertText, stockState, worstState } from "./stock-alert";

describe("stock alert", () => {
  it("grades units against the minimum", () => {
    assert.equal(stockState(20, 12), "ok");
    assert.equal(stockState(12, 12), "low");
    assert.equal(stockState(7, 12), "low");
    assert.equal(stockState(6, 12), "critical");
    assert.equal(stockState(1, 12), "critical");
    assert.equal(stockState(0, 12), "out");
    assert.equal(stockState(-4, 12), "out");
  });

  it("handles tiny minimums", () => {
    assert.equal(stockState(1, 1), "critical");
    assert.equal(stockState(2, 1), "ok");
    assert.equal(stockState(3, 0), "ok");
    assert.equal(stockState(0, 0), "out");
  });

  it("uses the product's own critical level", () => {
    // Agua: mínimo 10, crítico 4.
    assert.equal(stockState(11, 10, 4), "ok");
    assert.equal(stockState(10, 10, 4), "low");
    assert.equal(stockState(5, 10, 4), "low");
    assert.equal(stockState(4, 10, 4), "critical");
    assert.equal(stockState(1, 10, 4), "critical");
    assert.equal(stockState(0, 10, 4), "out");
    // Crítico 0: straight from yellow to red.
    assert.equal(stockState(1, 10, 0), "low");
    // A critical above the minimum is capped at the minimum.
    assert.equal(stockState(10, 10, 30), "critical");
  });

  it("falls back to the category, then to half the minimum", () => {
    assert.equal(effectiveCriticalStock(3, 8, 20), 3);
    assert.equal(effectiveCriticalStock(null, 8, 20), 8);
    assert.equal(effectiveCriticalStock(null, null, 20), 10);
    assert.equal(effectiveCriticalStock(null, null, 5), 3);
    assert.equal(effectiveCriticalStock(null, 8, 6), 6);
    assert.equal(effectiveCriticalStock(0, 8, 20), 0);
  });

  it("falls back to the category and picks the worst place", () => {
    assert.equal(effectiveMinStock(null, 5), 5);
    assert.equal(effectiveMinStock(0, 5), 0);
    assert.equal(effectiveMinStock(12, 5), 12);
    assert.equal(worstState("low", "ok", "critical"), "critical");
    assert.equal(worstState(), "ok");
  });

  it("says what to do", () => {
    assert.equal(stockAlertText("critical", "store", 3), "Quedan 3 unidades en Corpac-Hco: traslada de Almacén-Home.");
    assert.equal(stockAlertText("low", "warehouse", 1), "Queda 1 unidad en Almacén-Home: pídele al proveedor.");
    assert.equal(stockAlertText("out", "store", 0), "Se acabó en Corpac-Hco: traslada de Almacén-Home.");
    assert.match(stockAlertText("out", "store", -2), /2 unidades de menos/);
  });
});

describe("lowStockAlerts", () => {
  const row = (over: Partial<Parameters<typeof lowStockAlerts>[0][number]>) => ({
    productId: 1,
    productName: "Agua",
    categoryName: "Bebidas",
    isActive: true,
    trackStock: true,
    byLocation: {},
    minStock: 10,
    ...over,
  });

  it("lists the Tienda and the Almacén apart, worst first", () => {
    const alerts = lowStockAlerts(
      [
        row({ productId: 1, productName: "Agua", byLocation: { 1: 40, 2: 8 } }),
        row({ productId: 2, productName: "Chifles", byLocation: { 1: 3, 2: 2 } }),
        row({ productId: 3, productName: "Inca Kola", byLocation: { 1: 50, 2: 30 } }),
        row({ productId: 4, productName: "Galleta", byLocation: { 1: 0, 2: 0 }, trackStock: false }),
      ],
      { warehouseId: 1, storeId: 2 },
    );
    assert.deepEqual(
      alerts.map((a) => `${a.place}:${a.productName}:${a.state}`),
      ["store:Chifles:critical", "store:Agua:low", "warehouse:Chifles:critical"],
    );
  });

  it("grades each product with its own levels", () => {
    const alerts = lowStockAlerts(
      [
        row({ productId: 1, productName: "Agua", byLocation: { 2: 4 }, minStock: 10, criticalStock: 4 }),
        row({ productId: 2, productName: "Galleta", byLocation: { 2: 15 }, minStock: 20, criticalStock: 5 }),
        row({ productId: 3, productName: "Chifles", byLocation: { 2: 15 }, minStock: 10, criticalStock: 3 }),
      ],
      { storeId: 2 },
    );
    assert.deepEqual(
      alerts.map((a) => `${a.productName}:${a.state}:${a.criticalStock}`),
      ["Agua:critical:4", "Galleta:low:5"],
    );
  });
});
