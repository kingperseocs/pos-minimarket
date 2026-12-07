import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { proformaUnits, renderProformaTicket } from "./proforma-ticket";

const ticket = {
  business: { name: "NAVEGUZ", ruc: "20616413059" },
  number: "P001-00000123",
  issuedAt: new Date("2026-12-06T15:00:00Z"),
  cashierName: "Caja 1",
  customerName: null,
  customerDocNumber: null,
  paymentType: "cash" as const,
  items: [
    { productName: "Empanada", quantity: 1, unitPrice: 3, lineTotal: 3 },
    { productName: "Galletas <x6>", quantity: 4, unitPrice: 1, lineTotal: 4 },
  ],
  discounts: 0,
  total: 7,
};

describe("proforma ticket", () => {
  it("adds up the units of every line", () => {
    assert.equal(proformaUnits(ticket.items), 5);
  });

  it("shows the number, the product count and the SUNAT notice, escaping names", () => {
    const out = renderProformaTicket(ticket);
    assert.match(out, /PROFORMA P001-00000123/);
    assert.match(out, /CANT\. DE PRODUCTOS: 5/);
    assert.match(out, /\[4\] GALLETAS &lt;X6&gt;/);
    assert.match(out, /no válido como comprobante de pago SUNAT/);
    assert.match(out, /S\/ 7\.00/);
  });
});
