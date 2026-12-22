import type { TransferRequestLine, TransferRequestPriority } from "../entities/receiving";
import { packBaseName, pluralPack, unitsLabel } from "./packaging-description";

// How much to ask for a product running low at the kiosk: enough to reach
// twice its minimum, never more than the Almacén has. 0 = nothing to ask.
export function suggestTransferUnits(atPoint: number, minStock: number, available: number) {
  if (minStock <= 0 || available <= 0 || atPoint > minStock) return 0;
  return Math.min(available, Math.max(1, minStock * 2 - Math.max(atPoint, 0)));
}

// The suggested units said in the pack the Almacén moves: the biggest pack
// that fits whole in the suggestion ("2 Cajas" rather than 48 units), never
// more than the Almacén holds. No pack fits = in units.
export function suggestPresentation(
  suggestedUnits: number,
  available: number,
  packs: { id: number; unitsTotal: number }[],
): { presentationId: number | null; quantity: number } {
  const units = Math.max(0, Math.min(suggestedUnits, available));
  const fitting = packs
    .filter((p) => p.unitsTotal > 1 && p.unitsTotal <= units)
    .sort((a, b) => b.unitsTotal - a.unitsTotal);
  for (const pack of fitting) {
    const quantity = Math.min(
      Math.round(suggestedUnits / pack.unitsTotal),
      Math.floor(available / pack.unitsTotal),
    );
    if (quantity >= 1) return { presentationId: pack.id, quantity };
  }
  return { presentationId: null, quantity: units };
}

// "2 Cajas (48 unds)" when asked in a pack, else "48 unds".
export function requestLineText(line: Pick<TransferRequestLine, "units" | "presentationName" | "quantity">) {
  if (line.presentationName && line.quantity) {
    return `${line.quantity} ${pluralPack(packBaseName(line.presentationName), line.quantity)} (${unitsLabel(line.units)})`;
  }
  return unitsLabel(line.units);
}

export interface RequestGap {
  productName: string;
  requested: number;
  sent: number;
}

// What was dispatched short of the request (or not at all), for the notice.
export function requestGaps(
  requested: Pick<TransferRequestLine, "productId" | "productName" | "units">[],
  sent: { productId: number; units: number }[],
): RequestGap[] {
  const sentBy = new Map<number, number>();
  for (const line of sent) sentBy.set(line.productId, (sentBy.get(line.productId) ?? 0) + line.units);
  return requested
    .map((line) => ({
      productName: line.productName,
      requested: line.units,
      sent: sentBy.get(line.productId) ?? 0,
    }))
    .filter((gap) => gap.sent < gap.requested);
}

export type RestockBlock =
  | { kind: "no_stock" }
  | { kind: "requested"; requestId: number }
  | { kind: "in_transit"; transferId: number };

export interface RestockItem {
  productId: number;
  productName: string;
  state: "low" | "critical" | "out";
  // At the kiosk now.
  units: number;
  minStock: number;
  // In the Almacén now.
  available: number;
  // What to ask for (0 when blocked).
  suggested: number;
  // Why it can't be asked for right now, if so.
  blocked: RestockBlock | null;
}

// What the admin can ask the Almacén for, straight from the alert: each
// product running out at the kiosk with its suggested quantity, unless the
// Almacén has none or it was already asked for / is on its way.
export function restockSuggestions(input: {
  alerts: { productId: number; productName: string; state: RestockItem["state"]; units: number; minStock: number }[];
  available: Map<number, number>;
  pendingRequests: { id: number; lines: { productId: number }[] }[];
  inTransit: { id: number; lines: { productId: number }[] }[];
}): RestockItem[] {
  const requestOf = new Map<number, number>();
  for (const request of input.pendingRequests) {
    for (const line of request.lines) if (!requestOf.has(line.productId)) requestOf.set(line.productId, request.id);
  }
  const transferOf = new Map<number, number>();
  for (const transfer of input.inTransit) {
    for (const line of transfer.lines) if (!transferOf.has(line.productId)) transferOf.set(line.productId, transfer.id);
  }
  return input.alerts.map((alert) => {
    const available = Math.max(0, input.available.get(alert.productId) ?? 0);
    const requestId = requestOf.get(alert.productId);
    const transferId = transferOf.get(alert.productId);
    const blocked: RestockBlock | null =
      requestId !== undefined
        ? { kind: "requested", requestId }
        : transferId !== undefined
          ? { kind: "in_transit", transferId }
          : available <= 0
            ? { kind: "no_stock" }
            : null;
    const suggested = blocked ? 0 : Math.max(1, suggestTransferUnits(alert.units, alert.minStock, available));
    return { ...alert, available, suggested: Math.min(suggested, available), blocked };
  });
}

const PRIORITY_ORDER: Record<TransferRequestPriority, number> = { high: 0, medium: 1, low: 2 };

// What the Almacén prepares first: high priority, then medium, then low;
// within each, the oldest request first.
export function sortRequests<T extends { priority: TransferRequestPriority; createdAt: Date }>(requests: T[]) {
  return [...requests].sort(
    (a, b) =>
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

export interface SuggestedTransferLine {
  productId: number;
  presentationId: number | null;
  quantity: number;
}

// What the keeper should carry with no request in hand: each product running
// out at the point that can be sent now (not already asked for, on its way or
// missing in the Almacén), in the pack the Almacén moves. Most urgent first.
export function restockTransferLines(
  items: RestockItem[],
  products: { id: number; available: number; presentations: { id: number; unitsTotal: number }[] }[],
): SuggestedTransferLine[] {
  const urgency: Record<RestockItem["state"], number> = { out: 0, critical: 1, low: 2 };
  return [...items]
    .filter((item) => !item.blocked && item.suggested > 0)
    .sort((a, b) => urgency[a.state] - urgency[b.state])
    .flatMap((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product || product.available <= 0) return [];
      const pick = suggestPresentation(item.suggested, product.available, product.presentations);
      return pick.quantity > 0 ? [{ productId: item.productId, ...pick }] : [];
    });
}

// Several requests prepared as one transfer: one line per product. Asked in
// the same pack every time, the packs add up ("1 Caja" + "2 Cajas" = 3 Cajas);
// otherwise the units do.
export function mergeRequestLines(requests: { lines: TransferRequestLine[] }[]): TransferRequestLine[] {
  const merged = new Map<number, TransferRequestLine>();
  for (const line of requests.flatMap((r) => r.lines)) {
    const prev = merged.get(line.productId);
    if (!prev) {
      merged.set(line.productId, { ...line });
      continue;
    }
    const samePack =
      prev.presentationId !== null &&
      prev.presentationId === line.presentationId &&
      prev.quantity !== null &&
      line.quantity !== null;
    merged.set(line.productId, {
      ...prev,
      units: prev.units + line.units,
      presentationId: samePack ? prev.presentationId : null,
      presentationName: samePack ? prev.presentationName : null,
      quantity: samePack ? (prev.quantity ?? 0) + (line.quantity ?? 0) : null,
    });
  }
  return [...merged.values()];
}

// "Pedido #4" / "Pedidos #2, #3 y #4".
export function requestIdsText(ids: number[]) {
  if (ids.length === 0) return "";
  const tags = ids.map((id) => `#${id}`);
  if (tags.length === 1) return `Pedido ${tags[0]}`;
  return `Pedidos ${tags.slice(0, -1).join(", ")} y ${tags[tags.length - 1]}`;
}

// The most urgent of several requests' priorities (null without any).
export function highestPriority(priorities: TransferRequestPriority[]): TransferRequestPriority | null {
  return priorities.reduce<TransferRequestPriority | null>(
    (best, p) => (best === null || PRIORITY_ORDER[p] < PRIORITY_ORDER[best] ? p : best),
    null,
  );
}
