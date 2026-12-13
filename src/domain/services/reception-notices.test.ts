import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { noticeTime, receptionGapsNotice, receptionNotice } from "./reception-notices";

const receipt = (lines: { productName: string; receivedUnits: number }[]) => ({
  id: 23,
  supplierName: "BACKUS",
  receivedAt: new Date("2026-12-13T15:42:00Z"),
  createdByName: "Juan <Pérez>",
  lines,
});

describe("reception notices", () => {
  it("shows the time in Lima", () => {
    assert.equal(noticeTime(new Date("2026-12-13T15:42:00Z")), "13/12 10:42");
  });

  it("says who received what, without the invoice", () => {
    const text = receptionNotice(
      receipt([
        { productName: "Cerveza Pilsen 650 ml", receivedUnits: 12 },
        { productName: "Cristal 650 ml", receivedUnits: 12 },
        { productName: "Cerveza Pilsen 650 ml", receivedUnits: 12 },
      ]),
    );
    assert.ok(text.startsWith("📦 <b>Recepción #23 · BACKUS</b>"));
    assert.ok(text.includes("Recibió: Juan &lt;Pérez&gt; · 13/12 10:42 · Almacén-Home"));
    assert.ok(text.includes("• Cerveza Pilsen 650 ml — 24 und"));
    assert.ok(text.includes("Total: 2 productos · 36 und"));
    assert.ok(!/factura/i.test(text));
  });

  it("cuts the list at 5 products", () => {
    const lines = Array.from({ length: 8 }, (_, i) => ({ productName: `P${i + 1}`, receivedUnits: 1 }));
    const text = receptionNotice(receipt(lines));
    assert.ok(text.includes("• P5 — 1 und") && !text.includes("P6"));
    assert.ok(text.includes("+ 3 productos más"));
    assert.ok(text.includes("Total: 8 productos · 8 und"));
  });

  it("lists the differences with the invoice, or nothing when it matches", () => {
    const text = receptionGapsNotice({
      receiptId: 23,
      supplierName: "BACKUS",
      gaps: [
        { productName: "Pilsen 650 ml", units: -2 },
        { productName: "Guaraná", units: 1 },
      ],
    });
    assert.equal(
      text,
      "❗ <b>Diferencias en Recepción #23 · BACKUS</b>\n• faltaron 2 Pilsen 650 ml\n• sobraron 1 Guaraná",
    );
    assert.equal(receptionGapsNotice({ receiptId: 23, supplierName: null, gaps: [] }), null);
  });
});
