import type {
  StockTransferLine,
  TransferShortageReason,
  TransferStatus,
} from "../entities/receiving";
import type { LocationKind } from "../entities/inventory";
import { ValidationError } from "../errors";

// To the kiosk a transfer travels until the cashier checks what arrived;
// a vending machine has no cashier, so its units arrive on dispatch.
export function transferTravels(kind: LocationKind) {
  return kind === "store";
}

export interface ReceivedLine {
  itemId: number;
  receivedUnits: number;
  reason: TransferShortageReason | null;
}

// The cashier's count against what left the Almacén. Every dispatched line
// must be counted once, never above what was sent (that would make stock up)
// and every shortage needs a reason. Returns the transfer's new status.
export function checkTransferReceipt(
  dispatched: Pick<StockTransferLine, "itemId" | "units" | "productName">[],
  received: ReceivedLine[],
): { status: TransferStatus; lines: ReceivedLine[] } {
  const byItem = new Map(received.map((line) => [line.itemId, line]));
  if (byItem.size !== received.length) {
    throw new ValidationError("Un producto se contó dos veces");
  }
  let short = false;
  const lines = dispatched.map((line) => {
    const count = byItem.get(line.itemId);
    if (!count) throw new ValidationError(`Falta contar ${line.productName}`);
    byItem.delete(line.itemId);
    if (!Number.isInteger(count.receivedUnits) || count.receivedUnits < 0) {
      throw new ValidationError(`${line.productName}: la cantidad recibida no es válida`);
    }
    if (count.receivedUnits > line.units) {
      throw new ValidationError(
        `${line.productName}: se enviaron ${line.units} y no se puede recibir más de eso`,
      );
    }
    const missing = count.receivedUnits < line.units;
    if (missing && !count.reason) {
      throw new ValidationError(`${line.productName}: elige por qué faltan unidades`);
    }
    short ||= missing;
    return { ...count, reason: missing ? count.reason : null };
  });
  if (byItem.size > 0) throw new ValidationError("Uno de los productos no es de este traslado");
  return { status: short ? "received_with_shortage" : "received", lines };
}

// Dated lots that travelled with a line. When units are missing, they come
// off the lot that expires last, so the expiry alerts stay on the safe side.
export function lotsReceived<T extends { expiresAt: string; quantity: number }>(
  lots: T[],
  missing: number,
): T[] {
  let left = Math.max(0, missing);
  const latestFirst = [...lots].sort((a, b) => b.expiresAt.localeCompare(a.expiresAt));
  const kept = latestFirst.map((lot) => {
    const off = Math.min(left, lot.quantity);
    left -= off;
    return { ...lot, quantity: lot.quantity - off };
  });
  return kept
    .filter((lot) => lot.quantity > 0)
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
}
