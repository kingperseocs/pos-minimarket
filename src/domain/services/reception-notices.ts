import { STORE_TIME_ZONE } from "../value-objects/store-time";
import { WAREHOUSE_DISPLAY_NAME } from "./location-display";
import { escapeHtml } from "./notifications";

// The Telegram messages of 📦 Recepciones, plus the pieces the other
// operation messages share: "13/12 10:42" and a list cut at 5 lines.

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// "13/12 10:42", in the store's time.
export function noticeTime(date: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("es-PE", {
      timeZone: STORE_TIME_ZONE,
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(date))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.day}/${parts.month} ${parts.hour}:${parts.minute}`;
}

// "• Cerveza Pilsen 650 ml — 24 und", the first `max`, then "+ 3 productos más".
export function shortList(lines: { name: string; units: number }[], max = 5) {
  const shown = lines.slice(0, max).map((l) => `• ${escapeHtml(l.name)} — ${l.units} und`);
  const rest = lines.length - max;
  if (rest > 0) shown.push(`+ ${plural(rest, "producto más", "productos más")}`);
  return shown.join("\n");
}

// "Total: 6 productos · 96 und"
export function totalLine(lines: { units: number }[]) {
  const units = lines.reduce((sum, l) => sum + l.units, 0);
  return `Total: ${plural(lines.length, "producto", "productos")} · ${units} und`;
}

// 📦 what arrived from a supplier, counted by the Almacén. Without the
// invoice: it is a photo the admin checks apart.
export function receptionNotice(receipt: {
  id: number;
  supplierName: string | null;
  receivedAt: Date;
  createdByName: string | null;
  lines: { productName: string; receivedUnits: number }[];
}) {
  // One line per product, even if it came in two presentations or lots.
  const byProduct = new Map<string, number>();
  for (const line of receipt.lines) {
    byProduct.set(line.productName, (byProduct.get(line.productName) ?? 0) + line.receivedUnits);
  }
  const lines = [...byProduct].map(([name, units]) => ({ name, units }));
  const supplier = receipt.supplierName ? ` · ${escapeHtml(receipt.supplierName)}` : "";
  const by = receipt.createdByName ? escapeHtml(receipt.createdByName) : "—";
  return [
    `📦 <b>Recepción #${receipt.id}${supplier}</b>`,
    `Recibió: ${by} · ${noticeTime(receipt.receivedAt)} · ${WAREHOUSE_DISPLAY_NAME}`,
    "",
    shortList(lines),
    "",
    totalLine(lines),
  ].join("\n");
}

// ❗ what the invoice says against what was counted, when they differ.
// units < 0 = invoiced but didn't arrive; > 0 = arrived without being invoiced.
export function receptionGapsNotice(input: {
  receiptId: number;
  supplierName: string | null;
  gaps: { productName: string; units: number }[];
}) {
  if (input.gaps.length === 0) return null;
  const supplier = input.supplierName ? ` · ${escapeHtml(input.supplierName)}` : "";
  const lines = input.gaps.map((gap) =>
    gap.units < 0
      ? `• faltaron ${-gap.units} ${escapeHtml(gap.productName)}`
      : `• sobraron ${gap.units} ${escapeHtml(gap.productName)}`,
  );
  return [`❗ <b>Diferencias en Recepción #${input.receiptId}${supplier}</b>`, ...lines].join("\n");
}
