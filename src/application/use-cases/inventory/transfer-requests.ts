import {
  resolveTransferShortageSchema,
  transferRequestSchema,
} from "@/application/validation/receiving";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { InventoryRepository } from "@/domain/repositories/inventory-repository";
import { lowStockAlerts } from "@/domain/services/stock-alert";
import { restockSuggestions, sortRequests } from "@/domain/services/transfer-request";
import { ValidationError } from "@/domain/errors";
import type { ReceivingRepository } from "@/domain/repositories/receiving-repository";
import { aggregateQuantities } from "@/domain/services/stock-count";

type Deps = { receiving: ReceivingRepository; audit: AuditRepository };
type RequestDeps = Deps & { inventory: InventoryRepository };

// The admin asks the Almacén for what a point of sale needs. Returns the
// saved request, for the Telegram notice.
export async function createTransferRequestUseCase(deps: RequestDeps, input: unknown, actorId: number) {
  const data = transferRequestSchema.parse(input);
  // The same product twice adds up to one line.
  const totals = aggregateQuantities(
    data.lines.map((line) => ({ productId: line.productId, quantity: line.units })),
  );
  const lines = [...totals].map(([productId, units]) => ({ productId, units }));

  // Only what the Almacén has can be asked for: the request is always doable.
  const [locations, stock] = await Promise.all([
    deps.inventory.listLocations(),
    deps.inventory.listStock(),
  ]);
  const warehouseId = locations.find((l) => l.kind === "warehouse")?.id;
  if (warehouseId === undefined) throw new ValidationError("Almacén-Home no está configurado");
  for (const line of lines) {
    const product = stock.find((s) => s.productId === line.productId);
    const available = Math.max(0, product?.byLocation[warehouseId] ?? 0);
    if (line.units > available) {
      throw new ValidationError(
        available === 0
          ? `${product?.productName ?? "Un producto"}: no hay en Almacén-Home`
          : `${product?.productName ?? "Un producto"}: en Almacén-Home solo hay ${available} ${available === 1 ? "und" : "unds"}`,
      );
    }
  }
  const { id } = await deps.receiving.createTransferRequest({
    toLocationId: data.toLocationId,
    note: data.note,
    priority: data.priority,
    lines,
    actorId,
  });
  await deps.audit.record({
    type: "transfer_requested",
    actorId,
    payload: {
      requestId: id,
      toLocationId: data.toLocationId,
      priority: data.priority,
      lines: lines.length,
      units: lines.reduce((sum, line) => sum + line.units, 0),
      note: data.note,
    },
    occurredAt: new Date(),
  });
  return deps.receiving.findTransferRequest(id);
}

export async function cancelTransferRequestUseCase(deps: Deps, id: number, actorId: number) {
  await deps.receiving.cancelTransferRequest(id, actorId);
  await deps.audit.record({
    type: "transfer_request_cancelled",
    actorId,
    payload: { requestId: id },
    occurredAt: new Date(),
  });
  return deps.receiving.findTransferRequest(id);
}

// What the Almacén has to prepare: high priority first, then the oldest.
export async function listPendingTransferRequestsUseCase(repo: ReceivingRepository) {
  return sortRequests(await repo.listTransferRequests(50, ["pending"]));
}

// The admin closes a shortage: lost (merma), found at the kiosk or back at
// the Almacén. Returns what the Telegram notice needs.
export async function resolveTransferShortageUseCase(deps: Deps, input: unknown, actorId: number) {
  const data = resolveTransferShortageSchema.parse(input);
  const result = await deps.receiving.resolveTransferShortage({
    itemId: data.itemId,
    status: data.status,
    actorId,
  });
  await deps.audit.record({
    type: "transfer_shortage_resolved",
    actorId,
    payload: { ...result, itemId: data.itemId, status: data.status, note: data.note },
    occurredAt: new Date(),
  });
  return { ...result, status: data.status, note: data.note };
}

// What the admin can ask for from the alert itself ("Pedir a Almacén-Home"):
// the products running out at the kiosk, with suggested quantities, minus
// what the Almacén lacks or was already asked for / is on its way.
export async function getRestockSuggestionsUseCase(deps: {
  inventory: InventoryRepository;
  receiving: ReceivingRepository;
}) {
  const [locations, stock, pending, inTransit] = await Promise.all([
    deps.inventory.listLocations(),
    deps.inventory.listStock(),
    deps.receiving.listTransferRequests(50, ["pending"]),
    deps.receiving.listTransfers(50, { status: ["in_transit"] }),
  ]);
  const storeId = locations.find((l) => l.kind === "store")?.id ?? null;
  const warehouseId = locations.find((l) => l.kind === "warehouse")?.id;
  if (storeId === null || warehouseId === undefined) return { storeId, items: [] };
  const alerts = lowStockAlerts(stock, { storeId, warehouseId }).filter((a) => a.place === "store");
  const items = restockSuggestions({
    alerts,
    available: new Map(stock.map((s) => [s.productId, s.byLocation[warehouseId] ?? 0])),
    pendingRequests: pending.filter((r) => r.toLocationId === storeId),
    inTransit: inTransit.filter((t) => t.toLocationId === storeId),
  });
  return { storeId, items };
}
