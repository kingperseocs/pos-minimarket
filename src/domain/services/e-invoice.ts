// Pure rules of electronic invoicing at the till: which sales are emitted
// automatically, what customer data each document needs, and the request the
// billing engine ("motor") receives. No I/O here.

import type { SaleItemInput, SaleRecord } from "../entities/sale";
import type {
  CustomerDocType,
  EInvoicingSettings,
  IgvAffectation,
  NewSaleDocument,
  ReviewReason,
  SaleDocumentRequest,
} from "../entities/sale-document";
import { round2 } from "../value-objects/money";
import { isValidRuc } from "./ruc";

// A boleta above this total must identify the buyer (motor rule, RS 097-2012
// as amended: "clientes varios" only up to S/ 700).
export const BOLETA_ANONYMOUS_MAX = 700;

const DNI_PATTERN = /^\d{8}$/;

// Why a sale goes to review instead of being emitted. Sales with discounts,
// gifts, redeemed points or rounding wait for the accountant (D-19 to D-22):
// the motor does not express them yet.
export function reviewReasons(sale: SaleRecord): ReviewReason[] {
  const reasons: ReviewReason[] = [];
  if (sale.discountTotal > 0 || sale.promoDiscountId !== null) reasons.push("discount");
  if (sale.giftTotal > 0 || sale.items.some((item) => item.isGift)) reasons.push("gift");
  if (sale.redeemTotal > 0) reasons.push("redeem");
  if (sale.rounding !== 0) reasons.push("rounding");
  if (reasons.length === 0 && !totalsMatch(sale.items, sale.total)) {
    reasons.push("total_mismatch");
  }
  return reasons;
}

// The motor recomputes the total from quantity × price: it must equal what
// the customer paid, or the document would not match the sale.
export function totalsMatch(items: SaleItemInput[], total: number): boolean {
  const sum = items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  return Math.abs(round2(sum) - round2(total)) < 0.005;
}

// Problems with the document the cashier chose, in Spanish, ready to show.
// Empty when it can be issued.
export function documentRequestErrors(
  request: SaleDocumentRequest,
  total: number,
): string[] {
  const errors: string[] = [];
  const customer = request.customer ?? null;

  if (request.type === "factura") {
    if (!customer || customer.docType !== "6") {
      errors.push("La factura necesita el RUC del cliente.");
      return errors;
    }
  } else if (request.type === "boleta" && !customer && total > BOLETA_ANONYMOUS_MAX) {
    errors.push(
      `Una boleta de más de S/ ${BOLETA_ANONYMOUS_MAX} necesita el DNI o RUC del cliente.`,
    );
    return errors;
  }
  if (!customer) return errors;

  const number = customer.number.trim();
  if (customer.docType === "1" && !DNI_PATTERN.test(number)) {
    errors.push("El DNI debe tener 8 dígitos.");
  }
  if (customer.docType === "6" && !isValidRuc(number)) {
    errors.push("El RUC no es válido.");
  }
  if (!customer.name.trim()) {
    errors.push("Falta el nombre o la razón social del cliente.");
  }
  return errors;
}

// The document a sale gets when it reaches the server. Every sale gets one
// (decision of 2026-11-22). Without a request (sales queued by older POS
// versions) it is an anonymous boleta. If the customer data is missing or
// invalid, or the sale has discounts and the like, it waits in review: the
// money was already taken, so the sale itself is never rejected.
export function planSaleDocument(
  sale: SaleRecord,
  request: SaleDocumentRequest | undefined,
): NewSaleDocument {
  const chosen: SaleDocumentRequest = request ?? { type: "boleta" };
  if (chosen.type === "proforma") {
    // Internal sale: no SUNAT rules (discounts, gifts, the S/ 700 limit).
    // The customer is kept only if their data is valid.
    const valid = documentRequestErrors(chosen, sale.total).length === 0;
    return {
      docType: "proforma",
      ...documentCustomerFields(valid ? chosen : { type: "proforma" }),
      status: "issued",
      reviewReasons: [],
      idempotencyKey: sale.uuid,
    };
  }
  const reasons = reviewReasons(sale);
  const valid = documentRequestErrors(chosen, sale.total).length === 0;
  if (!valid) reasons.push("invalid_customer");
  return {
    docType: chosen.type,
    ...documentCustomerFields(valid ? chosen : { type: chosen.type }),
    status: reasons.length === 0 ? "queued" : "review",
    reviewReasons: reasons,
    idempotencyKey: sale.uuid,
  };
}

// The customer as stored on the document ("clientes varios" when none).
export function documentCustomerFields(request: SaleDocumentRequest): {
  customerDocType: CustomerDocType;
  customerDocNumber: string | null;
  customerName: string | null;
  customerAddress: string | null;
} {
  const customer = request.customer ?? null;
  if (!customer) {
    return { customerDocType: "0", customerDocNumber: null, customerName: null, customerAddress: null };
  }
  return {
    customerDocType: customer.docType,
    customerDocNumber: customer.number.trim(),
    customerName: customer.name.trim().toUpperCase(),
    customerAddress: customer.address?.trim() || null,
  };
}

export function seriesFor(
  type: SaleDocumentRequest["type"],
  settings: Pick<EInvoicingSettings, "boletaSeries" | "facturaSeries" | "proformaSeries">,
): string {
  if (type === "proforma") return settings.proformaSeries;
  return type === "factura" ? settings.facturaSeries : settings.boletaSeries;
}

// Affectation of a line: the global override wins (the accountant's answer
// applied to everything), else the product's own.
export function lineAffectation(
  product: IgvAffectation | undefined,
  globalOverride: IgvAffectation | null,
): IgvAffectation {
  return globalOverride ?? product ?? "10";
}

export interface MotorItem {
  codigo: string;
  descripcion: string;
  unidad: string;
  cantidad: string;
  precio_unitario: string;
  afectacion_igv: IgvAffectation;
}

export interface MotorCustomer {
  tipo_documento: "1" | "6";
  numero_documento: string;
  razon_social: string;
  direccion?: string;
}

export interface MotorIssueRequest {
  serie: string;
  // AAAA-MM-DD, only for a sale synced on a later day (D-23).
  fecha_emision?: string;
  cajero?: string;
  cliente?: MotorCustomer;
  items: MotorItem[];
}

export interface DocumentForPayload {
  series: string;
  customerDocType: CustomerDocType;
  customerDocNumber: string | null;
  customerName: string | null;
  customerAddress: string | null;
}

// The body of POST /boletas or /facturas. Amounts go as strings so no float
// rounding reaches the motor (it reads them as decimals). Prices include IGV,
// as charged at the till; the motor computes the tax.
export function buildIssueRequest(input: {
  document: DocumentForPayload;
  items: SaleItemInput[];
  affectations: Map<number, IgvAffectation>;
  globalOverride: IgvAffectation | null;
  cashierName?: string | null;
  // Store days (Lima) of the sale and of now: if they differ, the document
  // carries the sale's real date.
  saleDay?: string;
  today?: string;
}): MotorIssueRequest {
  const { document } = input;
  const request: MotorIssueRequest = {
    serie: document.series,
    items: input.items.map((item) => ({
      codigo: String(item.productId),
      descripcion: item.productName,
      unidad: "NIU",
      cantidad: String(item.quantity),
      precio_unitario: item.unitPrice.toFixed(2),
      afectacion_igv: lineAffectation(input.affectations.get(item.productId), input.globalOverride),
    })),
  };
  if (input.saleDay && input.today && input.saleDay !== input.today) {
    request.fecha_emision = input.saleDay;
  }
  const cashier = input.cashierName?.trim();
  if (cashier) request.cajero = cashier.slice(0, 100);
  if (document.customerDocType !== "0" && document.customerDocNumber && document.customerName) {
    request.cliente = {
      tipo_documento: document.customerDocType,
      numero_documento: document.customerDocNumber,
      razon_social: document.customerName,
    };
    if (document.customerAddress) request.cliente.direccion = document.customerAddress;
  }
  return request;
}
