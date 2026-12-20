import {
  TRANSFER_REQUEST_PRIORITY_ICONS,
  TRANSFER_REQUEST_PRIORITY_LABELS,
  TRANSFER_SHORTAGE_REASON_LABELS,
  TRANSFER_SHORTAGE_STATUS_LABELS,
  type StockTransfer,
  type TransferRequest,
  type TransferShortageResolution,
} from "../entities/receiving";
import { displayLocationName } from "./location-display";
import { escapeHtml } from "./notifications";
import { noticeTime, shortList, totalLine } from "./reception-notices";
import {
  highestPriority,
  mergeRequestLines,
  requestGaps,
  requestIdsText,
  requestLineText,
} from "./transfer-request";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const units = (n: number) => plural(n, "unidad", "unidades");

// "🔴 prioridad alta".
const priorityText = (request: Pick<TransferRequest, "priority">) =>
  `${TRANSFER_REQUEST_PRIORITY_ICONS[request.priority]} prioridad ${TRANSFER_REQUEST_PRIORITY_LABELS[request.priority].toLowerCase()}`;

function totals(transfer: StockTransfer, field: "units" | "received") {
  return transfer.lines.reduce(
    (sum, line) => sum + (field === "units" ? line.units : (line.receivedUnits ?? 0)),
    0,
  );
}

// 🔁 Traslado #34 · Almacén-Home → Corpac-Hco, who sent it and when, the
// first 5 products and the total. For the kiosk: "👀 revísalo"; with the
// admin's request: what was sent short of it.
export function transferDispatchedNotice(transfer: StockTransfer, requests: TransferRequest[] = []) {
  const from = escapeHtml(displayLocationName(transfer.fromName));
  const to = escapeHtml(displayLocationName(transfer.toName));
  const by = transfer.createdByName ? escapeHtml(transfer.createdByName) : "—";
  const priority = highestPriority(requests.map((r) => r.priority));
  const origin = priority
    ? ` · ${requestIdsText(requests.map((r) => r.id))} (${priorityText({ priority })})`
    : "";
  const lines = transfer.lines.map((line) => ({ name: line.productName, units: line.units }));
  const gaps = requests.length > 0 ? requestGaps(mergeRequestLines(requests), transfer.lines) : [];
  const parts = [
    `🔁 <b>Traslado #${transfer.id} · ${from} → ${to}</b>`,
    `Por: ${by} · ${noticeTime(transfer.createdAt)}${origin}`,
  ];
  if (transfer.note) parts.push(`📝 ${escapeHtml(transfer.note)}`);
  parts.push("", shortList(lines), "", totalLine(lines));
  if (gaps.length > 0) {
    parts.push(
      "",
      ...gaps.map((gap) =>
        gap.sent === 0
          ? `❗ ${escapeHtml(gap.productName)}: no se envió (se pidieron ${gap.requested})`
          : `❗ ${escapeHtml(gap.productName)}: se enviaron ${gap.sent} de ${gap.requested}`,
      ),
    );
  }
  if (transfer.status === "in_transit") parts.push("", `👀 ${to} debe revisarlo y confirmar que llegó todo.`);
  return parts.join("\n");
}

// 📝 the admin asks the Almacén for what the point of sale needs.
export function transferRequestedNotice(request: TransferRequest) {
  const to = escapeHtml(displayLocationName(request.toName));
  const by = request.requestedByName ? escapeHtml(request.requestedByName) : "El administrador";
  const total = request.lines.reduce((sum, line) => sum + line.units, 0);
  const lines = request.lines
    .slice(0, 15)
    .map((line) => `• ${escapeHtml(line.productName)} × ${escapeHtml(requestLineText(line))}`);
  if (request.lines.length > 15) lines.push(`• y ${request.lines.length - 15} más…`);
  const note = request.note ? `\n📝 ${escapeHtml(request.note)}` : "";
  return (
    `📝 <b>Pedido #${request.id} para Almacén-Home → ${to}</b>\n` +
    `${TRANSFER_REQUEST_PRIORITY_ICONS[request.priority]} <b>Prioridad ${TRANSFER_REQUEST_PRIORITY_LABELS[request.priority].toLowerCase()}</b>\n` +
    `Lo pidió ${by} · ${plural(request.lines.length, "producto", "productos")}, ${units(total)}.${note}\n\n` +
    `${lines.join("\n")}\n\n👉 Almacén-Home: prepáralo en Trasladar.`
  );
}

// 🚫 a request the admin withdrew.
export function transferRequestCancelledNotice(request: TransferRequest) {
  return `🚫 <b>Pedido #${request.id} cancelado</b>: Almacén-Home ya no necesita prepararlo.`;
}

// ✅ all arrived / ⚠️ something is missing, line by line.
export function transferReceivedNotice(transfer: StockTransfer) {
  const to = escapeHtml(displayLocationName(transfer.toName));
  const by = transfer.receivedByName ? escapeHtml(transfer.receivedByName) : "alguien";
  const note = transfer.receiveNote ? `\n📝 ${escapeHtml(transfer.receiveNote)}` : "";
  if (transfer.status === "received") {
    return (
      `✅ <b>Traslado #${transfer.id} recibido conforme en ${to}</b>\n` +
      `Revisó ${by} · ${plural(transfer.lines.length, "producto", "productos")}, ${units(totals(transfer, "units"))}. ¡Todo llegó bien!${note}`
    );
  }
  const missing = totals(transfer, "units") - totals(transfer, "received");
  const lines = transfer.lines.map((line) => {
    const received = line.receivedUnits ?? 0;
    const name = escapeHtml(line.productName);
    if (received >= line.units) return `✅ ${name} × ${line.units}`;
    const reason = line.shortageReason
      ? ` · ${TRANSFER_SHORTAGE_REASON_LABELS[line.shortageReason].toLowerCase()}`
      : "";
    return `❌ ${name}: llegaron <b>${received} de ${line.units}</b> (falta ${line.units - received}${reason})`;
  });
  return (
    `⚠️ <b>Traslado #${transfer.id} recibido con faltantes en ${to}</b>\n` +
    `Revisó ${by} · faltan ${units(missing)}.${note}\n\n${lines.join("\n")}\n\n` +
    "👉 Revísalo en Inventario → Traslados."
  );
}

const RESOLUTION_ICONS: Record<TransferShortageResolution, string> = {
  written_off: "🗑️",
  found_store: "🔎",
  returned_warehouse: "↩️",
};

// 🧾 the admin closed a shortage: lost, found at the kiosk or back home.
export function transferShortageResolvedNotice(input: {
  transferId: number;
  productName: string;
  missing: number;
  status: TransferShortageResolution;
  byName: string | null;
  note: string | null;
}) {
  const what =
    input.status === "written_off"
      ? "se registró como merma"
      : input.status === "found_store"
        ? "apareció en Corpac-Hco y ya se puede vender"
        : "regresó a Almacén-Home";
  const by = input.byName ? ` (${escapeHtml(input.byName)})` : "";
  const note = input.note ? `\n📝 ${escapeHtml(input.note)}` : "";
  return (
    `${RESOLUTION_ICONS[input.status]} <b>Faltante del traslado #${input.transferId} resuelto</b>${by}\n` +
    `${escapeHtml(input.productName)} × ${input.missing}: ${what} · ${TRANSFER_SHORTAGE_STATUS_LABELS[input.status]}.${note}`
  );
}

export const STALE_TRANSFER_HOURS = 2;

const hoursSince = (date: Date, now: Date) =>
  Math.floor((now.getTime() - new Date(date).getTime()) / 3_600_000);

// Transfers on their way for longer than they should: the kiosk forgot to
// check them, so the till still says "sin stock".
export function staleTransfers(transfers: StockTransfer[], now: Date, hours = STALE_TRANSFER_HOURS) {
  return transfers.filter((t) => t.status === "in_transit" && hoursSince(t.createdAt, now) >= hours);
}

// ⏳ Traslado #34 lleva 3 horas en camino sin confirmar en Corpac-Hco.
export function staleTransfersNotice(transfers: StockTransfer[], now: Date) {
  if (transfers.length === 0) return null;
  const lines = transfers.map((t) => {
    const hours = hoursSince(t.createdAt, now);
    const time = hours >= 24 ? plural(Math.floor(hours / 24), "día", "días") : plural(hours, "hora", "horas");
    return `• Traslado #${t.id} a ${escapeHtml(displayLocationName(t.toName))}: lleva ${time} en camino (despachó ${t.createdByName ? escapeHtml(t.createdByName) : "—"})`;
  });
  return (
    `⏳ <b>${plural(transfers.length, "traslado sin confirmar", "traslados sin confirmar")}</b>\n` +
    `${lines.join("\n")}\n\n👉 La caja debe revisarlos: hasta entonces esos productos no se venden.`
  );
}
