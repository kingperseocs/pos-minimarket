import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Sale } from "@/domain/entities/sale";
import type { SaleDocumentListItem } from "@/domain/entities/sale-document";
import { buildSalesReportSheets } from "./sales-report";

const soldAt = new Date("2026-12-01T15:00:00Z");

function doc(over: Partial<SaleDocumentListItem>): SaleDocumentListItem {
  return {
    id: 1, saleId: 1, saleUuid: "u", docType: "boleta", series: "B001", customerDocType: "0",
    customerDocNumber: null, customerName: null, customerAddress: null, status: "issued",
    reviewReasons: [], motorId: null, number: "B001-1", motorStatus: "ACEPTADO", sunatCode: null,
    sunatDescription: null, idempotencyKey: "k", attempts: 0, lastError: null, nextAttemptAt: soldAt,
    issuedAt: soldAt, createdAt: soldAt, saleTotal: 10, cashierId: 1, cancelledByNote: false,
    voidSent: false, soldAt, cashierName: "Oriana",
    ...over,
  };
}

function sale(over: Partial<Sale>): Sale {
  return {
    id: 1, uuid: "u", cashierId: 1, status: "completed", paymentType: "cash", subtotal: 10,
    discountTotal: 0, giftTotal: 0, courtesyApprovedByName: null, rounding: 0, total: 10,
    workerId: null, workerName: null, workerDni: null, workerVerification: "none" as Sale["workerVerification"],
    pointsEarned: 0, pointsRedeemed: 0, redeemTotal: 0, auditFlags: [], promoDiscountId: null,
    promoDiscountName: null, promoDiscountPercent: 0, clientCreatedAt: soldAt, syncedAt: null, createdAt: soldAt,
    items: [{ id: 1, saleId: 1, productId: 1, productName: "Crackelet", unitPrice: 2, quantity: 5, lineTotal: 10, unitCost: 1 }],
    ...over,
  };
}

describe("sales report sheets", () => {
  const sheets = buildSalesReportSheets({
    documents: [
      doc({}),
      doc({ id: 2, saleId: 2, number: "B001-2", status: "voided", saleTotal: 4 }),
    ],
    sales: [sale({}), sale({ id: 2, paymentType: "yape_plin", total: 4, items: [] })],
    motor: null,
    motorError: "sin conexión",
  });
  const [summary, documents, products] = sheets;

  it("has the three sheets", () => {
    assert.deepEqual(sheets.map((s) => s.name), ["Resumen", "Comprobantes", "Productos vendidos"]);
  });

  it("summarises the till, leaving annulled sales out of payment totals", () => {
    const row = (label: string) => summary.rows.find((r) => r[0] === label);
    assert.deepEqual(row("Ventas (todas)"), ["Ventas (todas)", 2, 14]);
    assert.deepEqual(row("Anulados"), ["Anulados", 1, 4]);
    assert.deepEqual(row("Efectivo"), ["Efectivo", 1, 10]);
    assert.deepEqual(row("Yape/Plin"), ["Yape/Plin", 0, 0]);
    assert.ok(summary.rows.some((r) => String(r[0]).includes("sin conexión")));
  });

  it("gives one readable row per sale", () => {
    assert.equal(documents.rows.length, 2);
    assert.equal(documents.rows[0][4], "Emitido");
    assert.equal(documents.rows[1][4], "Anulado");
    assert.equal(documents.rows[0][9], "Efectivo");
  });

  it("gives one row per product with its margin", () => {
    assert.deepEqual(products.rows[0].slice(4), ["Crackelet", 5, 2, null, "No", 10, 1, 5, 5]);
  });
});
