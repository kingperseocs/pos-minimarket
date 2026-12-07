import { NextResponse } from "next/server";
import { can } from "@/domain/entities/user";
import { MotorRejectedError, MotorUnavailableError } from "@/domain/errors";
import type { MotorFileKind, MotorPdfFormat } from "@/domain/repositories/e-invoicing-gateway";
import { userWithPermission } from "@/infrastructure/auth/guards";
import { eInvoicingGateway } from "@/infrastructure/e-invoicing";
import { BUSINESS } from "@/lib/business";
import { renderProformaTicket } from "@/infrastructure/printing/proforma-ticket";
import { saleDocumentRepository, saleRepository } from "@/infrastructure/repositories";

const KINDS: MotorFileKind[] = ["pdf", "xml", "cdr"];
const FORMATS: MotorPdfFormat[] = ["ticket", "a4", "a5"];

// The PDF / XML / CDR of a document, fetched from the motor with the POS's
// credentials (they never reach the browser). Looked up by the POS's own id:
// an arbitrary motor id is never accepted. A cashier gets those of the
// sales they charged; the admin, any.
export async function GET(request: Request, ctx: RouteContext<"/api/e-invoicing/documents/[id]/[kind]">) {
  const user = await userWithPermission("sell");
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id, kind } = await ctx.params;
  const documentId = Number(id);
  if (!Number.isInteger(documentId) || !KINDS.includes(kind as MotorFileKind)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const doc = await saleDocumentRepository.findById(documentId);
  // A cashier gets the files of the sales they charged; the admin, any.
  if (!doc || (!can(user.role, "manage") && doc.cashierId !== user.id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (doc.docType === "proforma") {
    return proformaFile(doc, kind as MotorFileKind);
  }
  if (!doc.motorId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const requested = new URL(request.url).searchParams.get("formato") ?? "ticket";
  const format = FORMATS.includes(requested as MotorPdfFormat) ? (requested as MotorPdfFormat) : "ticket";
  try {
    const file = await eInvoicingGateway.file(doc.motorId, kind as MotorFileKind, format);
    const headers = new Headers({ "Content-Type": file.contentType, "Cache-Control": "private, no-store" });
    // ?descarga=1 saves it instead of opening it in the browser.
    const download = new URL(request.url).searchParams.get("descarga") === "1";
    const disposition = file.contentDisposition ?? `inline; filename="${doc.number ?? "comprobante"}.${kind === "cdr" ? "zip" : kind}"`;
    headers.set("Content-Disposition", download ? disposition.replace(/^inline/, "attachment") : disposition);
    return new Response(file.body, { headers });
  } catch (error) {
    if (error instanceof MotorRejectedError) {
      return NextResponse.json({ error: error.message }, { status: error.status === 404 ? 404 : 422 });
    }
    if (error instanceof MotorUnavailableError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    throw error;
  }
}

// A proforma is printed by the POS (80 mm HTML, any format asked); it has no
// XML or CDR because it never goes to SUNAT.
async function proformaFile(
  doc: NonNullable<Awaited<ReturnType<typeof saleDocumentRepository.findById>>>,
  kind: MotorFileKind,
) {
  if (kind !== "pdf") {
    return NextResponse.json({ error: "Una proforma no tiene XML ni CDR: no se envía a SUNAT." }, { status: 404 });
  }
  const sale = await saleRepository.findById(doc.saleId);
  if (!sale || !doc.number) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const body = renderProformaTicket({
    business: BUSINESS,
    number: doc.number,
    issuedAt: doc.issuedAt ?? doc.soldAt,
    cashierName: doc.cashierName,
    customerName: doc.customerName,
    customerDocNumber: doc.customerDocNumber,
    paymentType: sale.paymentType,
    items: sale.items.map((item) => ({
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    })),
    discounts: Math.max(0, sale.subtotal - sale.total),
    total: sale.total,
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${doc.number}.html"`,
    },
  });
}
