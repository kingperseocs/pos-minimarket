// The printed proforma: an 80 mm ticket made by the POS itself (a proforma
// never reaches the motor, which prints boletas and facturas). Plain HTML
// with print styles: the till prints it from a hidden iframe like a PDF.

import { PAYMENT_TYPE_LABELS, type PaymentType } from "@/domain/entities/sale";
import { round2 } from "@/domain/value-objects/money";

export interface ProformaTicket {
  business: { name: string; ruc: string };
  number: string;
  issuedAt: Date;
  cashierName: string | null;
  customerName: string | null;
  customerDocNumber: string | null;
  paymentType: PaymentType;
  items: { productName: string; quantity: number; unitPrice: number; lineTotal: number }[];
  discounts: number;
  total: number;
}

const html = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const soles = (amount: number) => `S/ ${round2(amount).toFixed(2)}`;

const dateTime = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Lima",
});

export function proformaUnits(items: ProformaTicket["items"]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function renderProformaTicket(t: ProformaTicket): string {
  const lines = t.items
    .map(
      (item) => `<tr><td>[${item.quantity}] ${html(item.productName.toUpperCase())}<br><small>${item.quantity} x ${soles(item.unitPrice)}</small></td><td class="r">${soles(item.lineTotal)}</td></tr>`,
    )
    .join("");
  const customer = t.customerName
    ? `<p>CLIENTE: ${html(t.customerName)}${t.customerDocNumber ? ` · ${html(t.customerDocNumber)}` : ""}</p>`
    : "";
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>${html(t.number)}</title>
<style>
/* Chrome ignores "80mm auto" and falls back to A4: the script below sets
   the real height; this is the fallback if it does not run. */
@page { size: 80mm 200mm; margin: 0; }
html, body { height: auto; }
* { box-sizing: border-box; }
body { margin: 0; padding: 4mm; width: 80mm; font: 11px/1.35 "Courier New", monospace; color: #000; }
h1 { margin: 0; font-size: 15px; letter-spacing: 2px; text-align: center; }
.c { text-align: center; } .r { text-align: right; white-space: nowrap; vertical-align: top; }
p { margin: 1px 0; } small { color: #333; }
hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
table { width: 100%; border-collapse: collapse; } td { padding: 2px 0; }
.total td { font-size: 14px; font-weight: bold; }
.note { font-size: 10px; text-align: center; margin-top: 6px; }
</style>
<script>
// The page is exactly as long as the ticket, so the print preview (and the
// PDF) shows the 80 mm strip instead of a sheet with the ticket in a corner.
addEventListener("DOMContentLoaded", function () {
  var mm = Math.ceil(document.body.scrollHeight * 25.4 / 96) + 2;
  var style = document.createElement("style");
  style.textContent = "@page { size: 80mm " + mm + "mm; margin: 0; }";
  document.head.appendChild(style);
});
</script></head><body>
<h1>${html(t.business.name)}</h1>
<p class="c">RUC ${html(t.business.ruc)}</p>
<p class="c"><b>PROFORMA ${html(t.number)}</b></p>
<p class="c">${html(dateTime.format(t.issuedAt))}</p>
<hr>
${customer}${t.cashierName ? `<p>CAJERO: ${html(t.cashierName)}</p>` : ""}
<hr>
<table>${lines}</table>
<hr>
<p><b>CANT. DE PRODUCTOS: ${proformaUnits(t.items)}</b></p>
<hr>
<table>
${t.discounts > 0 ? `<tr><td>DESCUENTOS</td><td class="r">-${soles(t.discounts)}</td></tr>` : ""}
<tr class="total"><td>TOTAL</td><td class="r">${soles(t.total)}</td></tr>
<tr><td>PAGO</td><td class="r">${html(PAYMENT_TYPE_LABELS[t.paymentType].toUpperCase())}</td></tr>
</table>
<hr>
<p class="note">Documento interno, no válido como comprobante de pago SUNAT.<br>¡Gracias por su compra!</p>
</body></html>`;
}
