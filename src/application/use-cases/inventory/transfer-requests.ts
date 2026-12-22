import {
  resolveTransferShortageSchema,
  transferRequestSchema,
} from "@/application/validation/receiving";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { Presentation } from "@/domain/entities/presentation";
import type { InventoryRepository } from "@/domain/repositories/inventory-repository";
import type { PresentationRepository } from "@/domain/repositories/presentation-repository";
import { lowStockAlerts } from "@/domain/services/stock-alert";
import { restockSuggestions, sortRequests } from "@/domain/services/transfer-request";
import { ValidationError } from "@/domain/errors";
import type { ReceivingRepository } from "@/domain/repositories/receiving-repository";
import { aggregateQuantities } from "@/domain/services/stock-count";

type Deps = { receiving: ReceivingRepository; audit: AuditRepository };
// Who acts: the admin asks for any point; the cashier only for the kiosk,
// and cancels only their own requests.
export type RequestActor = { id: number; isAdmin: boolean };
type RequestDeps = Deps & { inventory: InventoryRepository; presentations: PresentationRepository };

// The admin or the cashier asks the Almacén for what a point of sale needs,
// in units or in a pack ("2 Cajas"). Returns the saved request, for the
// Telegram notice.
export async function createTransferRequestUseCase(deps: RequestDeps, input: unknown, actor: RequestActor) {
  const actorId = actor.id;
  const parsed = transferRequestSchema.parse(input);
  // The pack's size comes from the catalog, never from the browser.
  const packIds = [...new Set(parsed.lines.flatMap((l) => (l.presentationId === null ? [] : [l.presentationId])))];
  const packs = new Map(
    (await Promise.all(packIds.map((id) => deps.presentations.findById(id))))
      .filter((p): p is Presentation => p !== null)
      .map((p) => [p.id, p]),
  );
  // The same product in the same pack twice adds up to one line.
  const merged = new Map<string, { productId: number; presentationId: number | null; quantity: number }>();
  for (const line of parsed.lines) {
    if (line.presentationId !== null) {
      const pack = packs.get(line.presentationId);
      if (!pack || !pack.isActive || pack.productId !== line.productId) {
        throw new ValidationError("Una presentación ya no existe o no es de ese producto: vuelve a elegirla");
      }
    }
    const key = `${line.productId}:${line.presentationId ?? "u"}`;
    const prev = merged.get(key);
    merged.set(key, { ...line, quantity: (prev?.quantity ?? 0) + line.quantity });
  }
  const lines = [...merged.values()].map((line) => {
    const pack = line.presentationId === null ? null : (packs.get(line.presentationId) ?? null);
    return {
      productId: line.productId,
      presentationId: pack ? pack.id : null,
      quantity: pack ? line.quantity : null,
      units: line.quantity * (pack?.unitsTotal ?? 1),
    };
  });
  const unitsByProduct = aggregateQuantities(lines.map((l) => ({ productId: l.productId, quantity: l.units })));

  // Only what the Almacén has can be asked for: the request is always doable.
  const [locations, stock] = await Promise.all([
    deps.inventory.listLocations(),
    deps.inventory.listStock(),
  ]);
  const warehouseId = locations.find((l) => l.kind === "warehouse")?.id;
  if (warehouseId === undefined) throw new ValidationError("Almacén-Home no está configurado");
  // The cashier asks for the kiosk, whatever the browser sent.
  const storeId = locations.find((l) => l.kind === "store")?.id;
  if (!actor.isAdmin && storeId === undefined) throw new ValidationError("Corpac-Hco no está configurado");
  const data = actor.isAdmin ? parsed : { ...parsed, toLocationId: storeId! };
  for (const [productId, units] of unitsByProduct) {
    const product = stock.find((s) => s.productId === productId);
    const available = Math.max(0, product?.byLocation[warehouseId] ?? 0);
    if (units > available) {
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

export async function cancelTransferRequestUseCase(deps: Deps, id: number, actor: RequestActor) {
  const actorId = actor.id;
  if (!actor.isAdmin) {
    const request = await deps.receiving.findTransferRequest(id);
    if (!request || request.requestedById !== actorId) {
      throw new ValidationError("Solo puedes cancelar tus propios pedidos");
    }
  }
  // Only while pending: the repository refuses one already dispatched.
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
export async function getRestockSuggestionsUseCase(
  deps: {
    inventory: InventoryRepository;
    receiving: ReceivingRepository;
  },
  // The point of sale to restock; default the kiosk.
  toLocationId?: number,
) {
  const [locations, stock, pending, inTransit] = await Promise.all([
    deps.inventory.listLocations(),
    deps.inventory.listStock(),
    deps.receiving.listTransferRequests(50, ["pending"]),
    deps.receiving.listTransfers(50, { status: ["in_transit"] }),
  ]);
  const storeId =
    (toLocationId !== undefined
      ? locations.find((l) => l.id === toLocationId && l.kind !== "warehouse")?.id
      : locations.find((l) => l.kind === "store")?.id) ?? null;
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
