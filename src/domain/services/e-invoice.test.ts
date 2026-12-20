import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SaleItemInput, SaleRecord } from "../entities/sale";
import type { IgvAffectation } from "../entities/sale-document";
import {
  buildIssueRequest,
  documentCustomerFields,
  documentRequestErrors,
  lineAffectation,
  planSaleDocument,
  reviewReasons,
  seriesFor,
  totalsMatch,
} from "./e-invoice";

function item(over: Partial<SaleItemInput> = {}): SaleItemInput {
  return { productId: 1, productName: "Gaseosa 500 ml", unitPrice: 3.5, quantity: 2, lineTotal: 7, ...over };
}

function sale(over: Partial<SaleRecord> = {}): SaleRecord {
  return {
    uuid: "0b6f7a52-3c2e-4b0a-9f4e-1d2c3b4a5f60",
    shiftUuid: null,
    cashierId: 2,
    paymentType: "cash",
    items: [item()],
    clientCreatedAt: "2026-11-22T10:00:00-05:00",
    subtotal: 7,
    discountTotal: 0,
    giftTotal: 0,
    rounding: 0,
    total: 7,
    workerId: null,
    policyId: null,
    workerVerification: "none",
    pointsEarned: 0,
    pointsRedeemed: 0,
    redeemTotal: 0,
    auditFlags: [],
    promoDiscountId: null,
    promoDiscountPercent: 0,
    ...over,
  };
}

describe("reviewReasons", () => {
  it("a plain sale is emitted automatically", () => {
    assert.deepEqual(reviewReasons(sale()), []);
  });

  it("a worker sale that only earns points is still plain", () => {
    assert.deepEqual(reviewReasons(sale({ workerId: 5, pointsEarned: 7 })), []);
  });

  // D-19 and D-20: the motor expresses the worker discount (per line) and
  // the rounding, so those sales are emitted like any other.
  it("a worker discount with rounding is emitted automatically", () => {
    const discounted = sale({
      items: [
        item({ unitPrice: 3.5, quantity: 4, lineTotal: 14, discountUnitAmount: 0.5, discountAmount: 1.5 }),
        item({ productId: 2, productName: "Galletas", unitPrice: 7.82, quantity: 1, lineTotal: 7.82 }),
      ],
      subtotal: 21.82,
      discountTotal: 1.5,
      rounding: -0.32,
      total: 20,
      promoDiscountId: 3,
      promoDiscountPercent: 15,
    });
    assert.deepEqual(reviewReasons(discounted), []);
    assert.deepEqual(reviewReasons(sale({ promoDiscountId: 3 })), []);
  });

  it("gifts and redeemed points still wait for the accountant (D-21, D-22)", () => {
    assert.deepEqual(
      reviewReasons(
        sale({
          redeemTotal: 2,
          giftTotal: 3.5,
          items: [item(), item({ productId: 2, isGift: true, quantity: 1, lineTotal: 3.5 })],
          total: 5,
        }),
      ),
      ["gift", "redeem"],
    );
  });

  it("a discount or rounding the motor cannot express goes to review", () => {
    // The whole line given away as a discount: the motor needs it below the line.
    const whole = item({ unitPrice: 3.5, quantity: 2, lineTotal: 7, discountAmount: 7 });
    assert.deepEqual(reviewReasons(sale({ items: [whole], discountTotal: 7, total: 0 })), ["discount"]);
    assert.deepEqual(reviewReasons(sale({ rounding: 1, total: 8 })), ["rounding"]);
  });

  it("a discount that is not on the lines does not match the total", () => {
    assert.deepEqual(reviewReasons(sale({ discountTotal: 1, total: 6 })), ["total_mismatch"]);
  });

  it("a total that does not match the lines goes to review", () => {
    assert.deepEqual(reviewReasons(sale({ total: 7.5 })), ["total_mismatch"]);
  });
});

describe("totalsMatch", () => {
  it("tolerates float noise but not a cent", () => {
    const items = [item({ unitPrice: 0.1, quantity: 3, lineTotal: 0.3 })];
    assert.equal(totalsMatch(items, 0.3), true);
    assert.equal(totalsMatch(items, 0.31), false);
  });

  it("takes off the line discounts and adds the rounding, as the motor does", () => {
    const items = [
      item({ unitPrice: 3.5, quantity: 4, lineTotal: 14, discountAmount: 1.5 }),
      item({ productId: 2, unitPrice: 7.82, quantity: 1, lineTotal: 7.82 }),
    ];
    assert.equal(totalsMatch(items, 20.32), true);
    assert.equal(totalsMatch(items, 20, -0.32), true);
    assert.equal(totalsMatch(items, 20), false);
  });
});

describe("buildIssueRequest", () => {
  const affectations = new Map<number, IgvAffectation>([[1, "10"], [2, "20"]]);

  it("sends amounts as strings and the affectation per line", () => {
    const request = buildIssueRequest({
      document: { series: "B001", customerDocType: "0", customerDocNumber: null, customerName: null, customerAddress: null },
      items: [item(), item({ productId: 2, productName: "Pan", unitPrice: 0.2, quantity: 10, lineTotal: 2 })],
      affectations,
      globalOverride: null,
      cashierName: "CAJA 1",
    });
    assert.deepEqual(request, {
      serie: "B001",
      cajero: "CAJA 1",
      items: [
        { codigo: "1", descripcion: "Gaseosa 500 ml", unidad: "NIU", cantidad: "2", precio_unitario: "3.50", afectacion_igv: "10" },
        { codigo: "2", descripcion: "Pan", unidad: "NIU", cantidad: "10", precio_unitario: "0.20", afectacion_igv: "20" },
      ],
    });
  });

  it("sends the line discount and the rounding as 2-decimal strings", () => {
    const request = buildIssueRequest({
      document: { series: "B001", customerDocType: "0", customerDocNumber: null, customerName: null, customerAddress: null },
      items: [
        item({ unitPrice: 3.5, quantity: 4, lineTotal: 14, discountAmount: 1.5 }),
        item({ productId: 2, productName: "Galletas", unitPrice: 7.82, quantity: 1, lineTotal: 7.82, discountAmount: 0 }),
      ],
      affectations,
      globalOverride: null,
      rounding: -0.32,
    });
    assert.equal(request.redondeo, "-0.32");
    assert.equal(request.items[0].descuento, "1.50");
    assert.equal("descuento" in request.items[1], false);
  });

  it("leaves out the rounding when there is none", () => {
    const request = buildIssueRequest({
      document: { series: "B001", customerDocType: "0", customerDocNumber: null, customerName: null, customerAddress: null },
      items: [item()],
      affectations,
      globalOverride: null,
      rounding: 0,
    });
    assert.equal("redondeo" in request, false);
  });

  it("includes the customer of a factura and applies the override", () => {
    const request = buildIssueRequest({
      document: {
        series: "F001",
        customerDocType: "6",
        customerDocNumber: "20100055237",
        customerName: "ALICORP S.A.A.",
        customerAddress: "AV. ARGENTINA 4793",
      },
      items: [item()],
      affectations,
      globalOverride: "20",
    });
    assert.deepEqual(request.cliente, {
      tipo_documento: "6",
      numero_documento: "20100055237",
      razon_social: "ALICORP S.A.A.",
      direccion: "AV. ARGENTINA 4793",
    });
    assert.equal(request.items[0].afectacion_igv, "20");
    assert.equal(request.cajero, undefined);
  });
});

describe("planSaleDocument", () => {
  it("a proforma is issued at once, without SUNAT review or the S/ 700 limit", () => {
    const doc = planSaleDocument(sale({ total: 900, discountTotal: 5, rounding: -0.3 }), { type: "proforma" });
    assert.equal(doc.docType, "proforma");
    assert.equal(doc.status, "issued");
    assert.deepEqual(doc.reviewReasons, []);
    assert.equal(doc.customerDocType, "0");
  });

  it("a proforma keeps a valid customer and drops an invalid one", () => {
    const kept = planSaleDocument(sale(), {
      type: "proforma",
      customer: { docType: "1", number: "12345678", name: "Juan Pérez" },
    });
    assert.equal(kept.customerDocNumber, "12345678");
    const dropped = planSaleDocument(sale(), {
      type: "proforma",
      customer: { docType: "1", number: "123", name: "Juan" },
    });
    assert.equal(dropped.customerDocType, "0");
    assert.equal(dropped.status, "issued");
  });

  it("without a request it is an anonymous boleta keyed by the sale uuid", () => {
    const doc = planSaleDocument(sale(), undefined);
    assert.equal(doc.docType, "boleta");
    assert.equal(doc.status, "queued");
    assert.equal(doc.idempotencyKey, sale().uuid);
  });

  it("an anonymous boleta above S/ 700 waits in review", () => {
    const big = sale({ items: [item({ unitPrice: 800, quantity: 1, lineTotal: 800 })], subtotal: 800, total: 800 });
    const doc = planSaleDocument(big, { type: "boleta" });
    assert.equal(doc.status, "review");
    assert.deepEqual(doc.reviewReasons, ["invalid_customer"]);
  });
});
