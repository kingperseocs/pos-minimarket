// Telegram notices: stock running out (per product and place) and lots
// expiring. Each is sent once per change for the worse; when the problem is
// solved its memory is cleared, so it warns again next time.

import { displayLocationName } from "./location-display";
import type { StockPlace } from "./stock-alert";

export type StockNoticeState = "low" | "critical" | "out";
export type LotNoticeState = "soon" | "expired";
export type NoticeState = StockNoticeState | LotNoticeState;

export type Notice =
  | {
      kind: "stock";
      key: string;
      state: StockNoticeState;
      productName: string;
      place: StockPlace;
      locationName: string;
      units: number;
      minStock: number;
    }
  | {
      kind: "lot";
      key: string;
      state: LotNoticeState;
      productName: string;
      locationName: string;
      units: number;
      expiresAt: string;
      daysLeft: number;
    };

export const stockKey = (productId: number, locationId: number) => `stock:${productId}:${locationId}`;
export const lotKey = (lotId: number) => `lot:${lotId}`;

const RANK: Record<NoticeState, number> = { low: 1, critical: 2, out: 3, soon: 1, expired: 2 };

export interface NoticeDiff {
  // New or worse than what was sent: goes to Telegram.
  toSend: Notice[];
  // Still a problem but better than what was sent (out → low after a
  // partial transfer): only the memory is updated, no message.
  toUpdate: { key: string; state: NoticeState }[];
  // Solved: forget it, so it warns again next time.
  toClear: string[];
}

// `sent` holds only the keys of the same family as `current` (all "stock:"
// or all "lot:"), so a missing key means that problem is gone.
export function diffNotifications(current: Notice[], sent: Map<string, NoticeState>): NoticeDiff {
  const toSend: Notice[] = [];
  const toUpdate: { key: string; state: NoticeState }[] = [];
  const seen = new Set<string>();
  for (const notice of current) {
    seen.add(notice.key);
    const before = sent.get(notice.key);
    if (before === undefined || RANK[notice.state] > RANK[before]) toSend.push(notice);
    else if (RANK[notice.state] < RANK[before]) toUpdate.push({ key: notice.key, state: notice.state });
  }
  const toClear = [...sent.keys()].filter((key) => !seen.has(key));
  return { toSend, toUpdate, toClear };
}

export function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const ddmm = (dateKey: string) => {
  const [, month, day] = dateKey.split("-");
  return `${day}/${month}`;
};
const unitsText = (n: number) => (n === 1 ? "1 und" : `${n} und`);

const HEADINGS: Record<NoticeState, string> = {
  out: "❗🔴 <b>Agotado</b>",
  critical: "❗🟠 <b>Crítico</b>",
  low: "⚠️ <b>Bajo</b>",
  expired: "❗⛔ <b>Vencido</b>",
  soon: "📅 <b>Por vencer</b>",
};
const ORDER: NoticeState[] = ["out", "critical", "low", "expired", "soon"];

function line(notice: Notice) {
  const name = `<b>${escapeHtml(notice.productName)}</b>`;
  const where = escapeHtml(displayLocationName(notice.locationName));
  if (notice.kind === "stock") {
    const action = notice.place === "store" ? "Pídelo a Almacén-Home desde la campanita 🔔." : "Pídele al proveedor.";
    const amount =
      notice.state === "out"
        ? notice.units < 0
          ? `figura con ${unitsText(-notice.units)} de menos: cuéntalo`
          : "se acabó"
        : `quedan ${notice.units} (mín. ${notice.minStock})`;
    return `• ${name} — ${where}: ${amount}. ${action}`;
  }
  if (notice.state === "expired") {
    return `• ${name} — ${where}: ${unitsText(notice.units)} vencieron el ${ddmm(notice.expiresAt)}. Retíralo, no se vende.`;
  }
  const when =
    notice.daysLeft === 0 ? "hoy" : notice.daysLeft === 1 ? "mañana" : `en ${notice.daysLeft} días`;
  return `• ${name} — ${where}: ${unitsText(notice.units)} vencen el ${ddmm(notice.expiresAt)} (${when}). Ponlo adelante u ofértalo.`;
}

// One message, grouped from the most urgent down.
export function formatNotices(notices: Notice[]): string {
  return ORDER.flatMap((state) => {
    const group = notices.filter((n) => n.state === state);
    if (group.length === 0) return [];
    return [[HEADINGS[state], ...group.map(line)].join("\n")];
  }).join("\n\n");
}

// Of the stock alerts just cleared, the products that have stock again
// (not the ones that left the list because they were turned off or stopped
// tracking stock). One name per product, in the order of the alerts.
export function restockedNames(
  cleared: string[],
  stock: { productId: number; productName: string; isActive: boolean; trackStock: boolean }[],
): string[] {
  const names: string[] = [];
  for (const key of cleared) {
    const [kind, productId] = key.split(":");
    if (kind !== "stock") continue;
    const product = stock.find((s) => s.productId === Number(productId));
    if (!product?.isActive || !product.trackStock) continue;
    if (!names.includes(product.productName)) names.push(product.productName);
  }
  return names;
}

// ✅ Con stock: Galleta Ritz…, Agua Cielo… — the alert was taken care of.
export function formatRestocked(names: string[]): string | null {
  if (names.length === 0) return null;
  return `✅ <b>Con stock:</b> ${names.map(escapeHtml).join(", ")}`;
}

// The 8 am summary: what is still pending today. Null when all is fine.
export function formatDailySummary(stock: Notice[], lots: Notice[]): string | null {
  if (stock.length === 0 && lots.length === 0) return null;
  const products = new Set(stock.map((n) => n.productName)).size;
  const out = stock.filter((n) => n.state === "out").length;
  const expired = lots.filter((n) => n.state === "expired").length;
  const soon = lots.length - expired;
  const parts = [
    products > 0 && `${products} por acabarse${out > 0 ? ` (${out} agotado${out === 1 ? "" : "s"})` : ""}`,
    expired > 0 && `${expired} lote${expired === 1 ? "" : "s"} vencido${expired === 1 ? "" : "s"}`,
    soon > 0 && `${soon} lote${soon === 1 ? "" : "s"} por vencer`,
  ].filter(Boolean);
  return [`☀️ <b>Buenos días.</b> Pendiente hoy: ${parts.join(" · ")}.`, formatNotices([...lots, ...stock])].join(
    "\n\n",
  );
}
