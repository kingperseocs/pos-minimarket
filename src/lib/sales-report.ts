// The three sheets of the sales Excel ("Ventas realizadas" → Excel): a
// summary of the day, one row per sale and one row per product sold.
// Plain data in, plain rows out, so it can be tested without a database.

import { CARD_TONE_LABELS, toCardRow } from "@/components/e-invoicing/card-row";
import { AUDIT_FLAG_LABELS } from "@/domain/entities/audit";
import { PAYMENT_TYPE_LABELS, PAYMENT_TYPES, type Sale } from "@/domain/entities/sale";
import {
  REVIEW_REASON_LABELS,
  SALE_DOCUMENT_TYPE_LABELS,
  type SaleDocumentListItem,
} from "@/domain/entities/sale-document";
import { round2 } from "@/domain/value-objects/money";
import type { MotorDailyReport } from "@/application/use-cases/e-invoicing/daily-report";
import { exportDateTime, type XlsxCell, type XlsxSheet } from "@/infrastructure/export/xlsx";

const CUSTOMER_DOC_LABELS: Record<string, string> = { "0": "Sin documento", "1": "DNI", "6": "RUC" };

type Doc = SaleDocumentListItem;

// "Emitido", "Anulado", "En revisión"… as the document cards show it.
export function documentStateLabel(doc: Doc): string {
  const row = toCardRow(doc);
  if (row.tone === "ok") return doc.docType === "proforma" ? "Proforma (sin SUNAT)" : "Emitido";
  return CARD_TONE_LABELS[row.tone] ?? row.tone;
}

const isCancelled = (doc: Doc) => toCardRow(doc).cancelled;
const sum = (docs: Doc[]) => round2(docs.reduce((total, d) => total + d.saleTotal, 0));

function summarySheet(
  docs: Doc[],
  sales: Map<number, Sale>,
  motor: MotorDailyReport | null,
  motorError: string | null,
): XlsxSheet {
  const rows: XlsxCell[][] = [];
  const sectionRows: number[] = [];
  const section = (title: string) => {
    sectionRows.push(rows.length);
    rows.push([title, null, null]);
  };
  const line = (label: string, docsOf: Doc[]) => rows.push([label, docsOf.length, sum(docsOf)]);

  const counted = docs.filter((d) => !isCancelled(d));
  section("EN LA CAJA");
  line("Ventas (todas)", docs);
  line("Emitidos a SUNAT", docs.filter((d) => d.status === "issued" && d.docType !== "proforma" && !isCancelled(d)));
  line("Anulados", docs.filter(isCancelled));
  line("Proformas (sin SUNAT)", docs.filter((d) => d.docType === "proforma"));
  line("En revisión", docs.filter((d) => d.status === "review"));
  line(
    "Por emitir o con error",
    docs.filter((d) => d.status === "queued" || d.status === "sending" || d.status === "failed"),
  );

  section("POR MEDIO DE PAGO (sin anulados)");
  for (const type of PAYMENT_TYPES) {
    line(PAYMENT_TYPE_LABELS[type], counted.filter((d) => sales.get(d.saleId)?.paymentType === type));
  }

  section("POR CAJERO (sin anulados)");
  const cashiers = [...new Set(counted.map((d) => d.cashierName ?? "Sin cajero"))].sort();
  for (const name of cashiers) line(name, counted.filter((d) => (d.cashierName ?? "Sin cajero") === name));

  section("DECLARADO A SUNAT (soles)");
  const pen = motor?.monedas.find((m) => m.moneda === "PEN");
  if (motorError) {
    rows.push([`No se pudo consultar el sistema de facturación: ${motorError}`, null, null]);
  } else if (!pen) {
    rows.push(["Sin comprobantes en soles este día", null, null]);
  } else {
    const amount = (label: string, value: string) => rows.push([label, null, Number(value)]);
    amount("Ventas (boletas y facturas)", pen.resumen.ventas);
    amount("Notas de crédito", pen.resumen.notas_credito);
    amount("Notas de débito", pen.resumen.notas_debito);
    amount("Neto", pen.resumen.neto);
    amount("IGV", pen.resumen.igv);
    amount("Operaciones gravadas", pen.resumen.op_gravadas);
    amount("Operaciones exoneradas", pen.resumen.op_exoneradas);
    amount("Operaciones inafectas", pen.resumen.op_inafectas);
    for (const t of pen.por_tipo) rows.push([`Tipo: ${t.tipo_descripcion}`, t.cantidad, Number(t.importe)]);
    for (const c of pen.por_cajero) rows.push([`Cajero en SUNAT: ${c.cajero}`, c.cantidad, Number(c.neto)]);
    for (const s of motor!.por_estado.filter((x) => x.cantidad > 0)) {
      rows.push([`Estado en SUNAT: ${s.estado}`, s.cantidad, null]);
    }
    if (motor!.por_enviar > 0) rows.push(["Por enviar a SUNAT (se reenvían solos)", motor!.por_enviar, null]);
  }

  return {
    name: "Resumen",
    columns: [
      { header: "Concepto", width: 44 },
      { header: "Cantidad", width: 10 },
      { header: "Importe (S/)", width: 14 },
    ],
    rows,
    sectionRows,
  };
}

function documentsSheet(docs: Doc[], sales: Map<number, Sale>): XlsxSheet {
  const rows = docs.map((d) => {
    const sale = sales.get(d.saleId);
    const notes = [
      ...d.reviewReasons.map((r) => REVIEW_REASON_LABELS[r] ?? r),
      d.lastError,
    ].filter(Boolean);
    return [
      exportDateTime(d.soldAt),
      d.saleId,
      SALE_DOCUMENT_TYPE_LABELS[d.docType],
      d.number ?? "Sin número aún",
      documentStateLabel(d),
      d.motorStatus,
      d.customerName ?? "Clientes varios",
      d.customerDocNumber ? `${CUSTOMER_DOC_LABELS[d.customerDocType] ?? ""} ${d.customerDocNumber}`.trim() : "",
      d.cashierName,
      sale ? PAYMENT_TYPE_LABELS[sale.paymentType] : "",
      sale?.subtotal ?? null,
      sale?.discountTotal || null,
      sale?.promoDiscountPercent ? `${sale.promoDiscountPercent}%${sale.promoDiscountName ? ` (${sale.promoDiscountName})` : ""}` : "",
      sale?.giftTotal || null,
      sale?.redeemTotal || null,
      sale?.rounding || null,
      d.saleTotal,
      sale?.workerName ?? "",
      sale?.workerDni ?? "",
      sale?.pointsEarned || null,
      (sale?.auditFlags ?? []).map((f) => AUDIT_FLAG_LABELS[f] ?? f).join(", "),
      notes.join(" · "),
    ];
  });

  return {
    name: "Comprobantes",
    columns: [
      { header: "Fecha y hora", width: 17 },
      { header: "N° de venta", width: 9 },
      { header: "Tipo de comprobante", width: 12 },
      { header: "N° de comprobante", width: 15 },
      { header: "Estado", width: 18 },
      { header: "Estado en SUNAT", width: 13 },
      { header: "Cliente", width: 26 },
      { header: "Documento del cliente", width: 16 },
      { header: "Cajero", width: 22 },
      { header: "Medio de pago", width: 11 },
      { header: "Subtotal (S/)", width: 11 },
      { header: "Descuento (S/)", width: 11 },
      { header: "Descuento % aplicado", width: 16 },
      { header: "Regalo de cumpleaños (S/)", width: 12 },
      { header: "Canje de puntos (S/)", width: 11 },
      { header: "Redondeo (S/)", width: 10 },
      { header: "Total cobrado (S/)", width: 12 },
      { header: "Trabajador con descuento", width: 28 },
      { header: "DNI del trabajador", width: 11 },
      { header: "Puntos ganados", width: 9 },
      { header: "Alertas de auditoría", width: 28 },
      { header: "Motivo de revisión o error de SUNAT", width: 36 },
    ],
    rows,
  };
}

function productsSheet(docs: Doc[], sales: Map<number, Sale>): XlsxSheet {
  const rows: XlsxCell[][] = [];
  for (const d of docs) {
    const sale = sales.get(d.saleId);
    if (!sale) continue;
    for (const item of sale.items) {
      const discount = item.discountAmount ?? 0;
      const charged = item.isGift ? 0 : round2(item.lineTotal - discount);
      const cost = item.unitCost == null ? null : round2(item.unitCost * item.quantity);
      rows.push([
        exportDateTime(d.soldAt),
        d.number ?? `Venta ${d.saleId}`,
        documentStateLabel(d),
        d.cashierName,
        item.productName,
        item.quantity,
        item.unitPrice,
        discount || null,
        item.isGift ? "Sí" : "No",
        charged,
        item.unitCost ?? null,
        cost,
        cost === null ? null : round2(charged - cost),
      ]);
    }
  }

  return {
    name: "Productos vendidos",
    columns: [
      { header: "Fecha y hora", width: 17 },
      { header: "N° de comprobante", width: 15 },
      { header: "Estado", width: 18 },
      { header: "Cajero", width: 22 },
      { header: "Producto", width: 34 },
      { header: "Cantidad", width: 9 },
      { header: "Precio unitario (S/)", width: 11 },
      { header: "Descuento (S/)", width: 11 },
      { header: "Regalo de cumpleaños", width: 11 },
      { header: "Total de la línea (S/)", width: 12 },
      { header: "Costo unitario (S/)", width: 11 },
      { header: "Costo total (S/)", width: 11 },
      { header: "Utilidad (S/)", width: 11 },
    ],
    rows,
  };
}

export function buildSalesReportSheets(input: {
  documents: Doc[];
  sales: Sale[];
  motor: MotorDailyReport | null;
  motorError: string | null;
}): XlsxSheet[] {
  const sales = new Map(input.sales.map((s) => [s.id, s]));
  // Oldest first: the day reads from opening to closing.
  const docs = [...input.documents].sort((a, b) => a.soldAt.getTime() - b.soldAt.getTime());
  return [
    summarySheet(docs, sales, input.motor, input.motorError),
    documentsSheet(docs, sales),
    productsSheet(docs, sales),
  ];
}
