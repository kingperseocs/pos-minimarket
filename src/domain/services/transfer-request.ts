import type { TransferRequestLine, TransferRequestPriority } from "../entities/receiving";

// How much to ask for a product running low at the kiosk: enough to reach
// twice its minimum, never more than the Almacén has. 0 = nothing to ask.
export function suggestTransferUnits(atPoint: number, minStock: number, available: number) {
  if (minStock <= 0 || available <= 0 || atPoint > minStock) return 0;
  return Math.min(available, Math.max(1, minStock * 2 - Math.max(atPoint, 0)));
}

export interface RequestGap {
  productName: string;
  requested: number;
  sent: number;
}

// What was dispatched short of the request (or not at all), for the notice.
export function requestGaps(
  requested: TransferRequestLine[],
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
