import type { DocumentCustomer, ReviewReason, SaleDocumentListItem } from "@/domain/entities/sale-document";
import { ValidationError } from "@/domain/errors";
import { documentCustomerFields, documentRequestErrors } from "@/domain/services/e-invoice";
import { type IssueDeps, type IssueOutcome, issueSaleDocument } from "./issue-sale-document";

// Admin actions on one electronic document. Each one leaves it queued and
// tries to issue it right away; if the motor is down, the outbox retries.

async function load(deps: IssueDeps, id: number): Promise<SaleDocumentListItem> {
  const doc = await deps.documents.findById(id);
  if (!doc) throw new ValidationError("El comprobante no existe.");
  if (doc.docType === "proforma") {
    throw new ValidationError("Una proforma es un documento interno: no se envía a SUNAT.");
  }
  return doc;
}

type Reviewed = Pick<SaleDocumentListItem, "status" | "reviewReasons">;

// Reasons the motor now expresses (D-19, D-20): a document held only for
// them can go out. Before sending, issueSaleDocument checks that the total
// equals what was charged.
const MOTOR_READY: ReviewReason[] = ["discount", "rounding"];

function onlyFor(doc: Reviewed, allowed: ReviewReason[]): boolean {
  return (
    doc.status === "review" &&
    doc.reviewReasons.length > 0 &&
    doc.reviewReasons.every((reason) => allowed.includes(reason))
  );
}

// The admin corrects the customer of a document in review for it. Gifts and
// points still wait for the accountant (D-21, D-22).
export function canApprove(doc: Reviewed): boolean {
  return doc.reviewReasons.includes("invalid_customer") && onlyFor(doc, ["invalid_customer", ...MOTOR_READY]);
}

// A document held only for discount or rounding is emitted as it is.
export function canRelease(doc: Reviewed): boolean {
  return onlyFor(doc, MOTOR_READY);
}

const ACCOUNTANT_WAIT =
  "Este comprobante espera la respuesta del contador (regalo de cumpleaños o canje de puntos).";

// SUNAT rejected the issued document: it does not exist for SUNAT, so a new
// one (new number, new idempotency key) can be issued for the same sale.
export function canReissue(doc: Pick<SaleDocumentListItem, "status" | "motorStatus">): boolean {
  return doc.status === "issued" && doc.motorStatus === "RECHAZADO";
}

// Asks the motor for SUNAT's current verdict (a PENDIENTE that got accepted,
// an annulment that went through…).
export async function refreshDocumentStatus(deps: IssueDeps, id: number): Promise<SaleDocumentListItem> {
  const doc = await load(deps, id);
  if (!doc.motorId) throw new ValidationError("El comprobante todavía no se emitió.");
  const current = await deps.gateway.get(doc.motorId);
  await deps.documents.updateMotorStatus(doc.id, current);
  return load(deps, id);
}

// A failed document (motor down too long, or refused and since fixed, e.g.
// a missing series) goes back to the queue now.
export async function retryDocument(deps: IssueDeps, id: number): Promise<IssueOutcome> {
  const doc = await load(deps, id);
  if (doc.status !== "failed" && doc.status !== "queued") {
    throw new ValidationError("Solo se reintentan los comprobantes por emitir o con error.");
  }
  await deps.documents.requeue(doc.id, {});
  return issueSaleDocument(deps, doc.saleUuid);
}

// The admin fixes the customer of a document that was in review for it.
export async function approveReviewedDocument(
  deps: IssueDeps,
  id: number,
  customer: DocumentCustomer | null,
): Promise<IssueOutcome> {
  const doc = await load(deps, id);
  if (!canApprove(doc)) throw new ValidationError(ACCOUNTANT_WAIT);
  const request = { type: doc.docType, customer };
  const errors = documentRequestErrors(request, doc.saleTotal);
  if (errors.length > 0) throw new ValidationError(errors[0]);
  await deps.documents.requeue(doc.id, { customer: documentCustomerFields(request), clearReview: true });
  return issueSaleDocument(deps, doc.saleUuid);
}

// Emits a document that was held for its discount or rounding before the
// motor could express them (D-19, D-20), with the sale's real date (D-23).
export async function releaseReviewedDocument(deps: IssueDeps, id: number): Promise<IssueOutcome> {
  const doc = await load(deps, id);
  if (!canRelease(doc)) {
    throw new ValidationError(
      doc.reviewReasons.includes("invalid_customer")
        ? "Primero corrige los datos del cliente."
        : ACCOUNTANT_WAIT,
    );
  }
  await deps.documents.requeue(doc.id, { clearReview: true });
  return issueSaleDocument(deps, doc.saleUuid);
}

// Issues a new document for a sale whose document SUNAT rejected. The key
// changes (uuid:r1, uuid:r2…) so the motor creates a new one instead of
// returning the rejected document.
export async function reissueRejectedDocument(deps: IssueDeps, id: number): Promise<IssueOutcome> {
  const doc = await load(deps, id);
  if (!canReissue(doc)) {
    throw new ValidationError("Solo se reemiten comprobantes rechazados por SUNAT.");
  }
  const previous = doc.idempotencyKey.match(/:r(\d+)$/);
  const next = previous ? Number(previous[1]) + 1 : 1;
  await deps.documents.requeue(doc.id, {
    idempotencyKey: `${doc.saleUuid}:r${next}`,
    resetMotor: true,
  });
  return issueSaleDocument(deps, doc.saleUuid);
}
