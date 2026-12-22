import { isPointOfSale } from "@/domain/entities/inventory";
import { ValidationError } from "@/domain/errors";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { InventoryRepository } from "@/domain/repositories/inventory-repository";
import type { PresentationRepository } from "@/domain/repositories/presentation-repository";
import type { ReceivingRepository } from "@/domain/repositories/receiving-repository";
import { checkTransfer } from "@/domain/services/receiving";
import { aggregateQuantities } from "@/domain/services/stock-count";
import { mergeCaptureSources } from "@/domain/value-objects/capture-source";
import { transferSchema } from "@/application/validation/receiving";

// Almacén → a point of sale: the kiosk (then it shows up at the till) or a
// vending machine.
export async function transferStockUseCase(
  repos: {
    receiving: ReceivingRepository;
    inventory: InventoryRepository;
    presentations: PresentationRepository;
    audit: AuditRepository;
  },
  input: unknown,
  actorId: number,
) {
  const data = transferSchema.parse(input);
  // Every request this transfer closes, once each.
  const requestIds = [...new Set([...(data.requestIds ?? []), ...(data.requestId ? [data.requestId] : [])])];
  const [presentations, locations, stock] = await Promise.all([
    repos.presentations.listAll(),
    repos.inventory.listLocations(),
    repos.inventory.listStock(),
  ]);
  const warehouse = locations.find((l) => l.kind === "warehouse");
  if (!warehouse) throw new ValidationError("Almacén-Home no está configurado");
  // Only active locations are listed, so an inactive point isn't found.
  const destination = data.toLocationId
    ? locations.find((l) => l.id === data.toLocationId)
    : locations.find((l) => l.kind === "store");
  if (!destination || !isPointOfSale(destination.kind)) {
    throw new ValidationError(
      data.toLocationId ? "Elige un punto de venta activo" : "No hay un quiosco configurado",
    );
  }

  // Presentations to units (1 Display = 24), then one total per product.
  const units = data.lines.map((line) => {
    if (line.presentationId === null) {
      return { productId: line.productId, quantity: line.quantity };
    }
    const presentation = presentations.find(
      (p) => p.id === line.presentationId && p.productId === line.productId,
    );
    if (!presentation?.isActive) {
      throw new ValidationError("Una de las presentaciones no es válida");
    }
    return {
      productId: line.productId,
      quantity: line.quantity * presentation.unitsTotal,
    };
  });
  const totals = aggregateQuantities(units);

  // Friendly check by name first; the repository checks again under lock.
  for (const [productId, requested] of totals) {
    const product = stock.find((s) => s.productId === productId);
    if (!product) throw new ValidationError("Uno de los productos no existe");
    try {
      checkTransfer(product.byLocation[warehouse.id] ?? 0, requested);
    } catch (error) {
      throw new ValidationError(`${product.productName}: ${(error as Error).message}`);
    }
  }

  const result = await repos.receiving.createTransfer({
    lines: [...totals].map(([productId, quantity]) => ({
      productId,
      units: quantity,
      captureSource: mergeCaptureSources(
        data.lines.filter((l) => l.productId === productId).map((l) => l.captureSource),
      ),
    })),
    toLocationId: destination.id,
    note: data.note,
    actorId,
    requestIds,
  });
  await repos.audit.record({
    type: "transfer_dispatched",
    actorId,
    payload: {
      transferId: result.id,
      requestIds,
      toLocationId: destination.id,
      lines: totals.size,
      units: [...totals.values()].reduce((sum, units) => sum + units, 0),
      inTransit: result.inTransit,
    },
    occurredAt: new Date(),
  });
  return result;
}

export function listTransfersUseCase(repo: ReceivingRepository) {
  return repo.listTransfers(100);
}

export const TRANSFER_HISTORY_PAGE_SIZE = 10;

// One page of the transfer history. A page past the end shows the last one.
export async function listTransferHistoryUseCase(repo: ReceivingRepository, requestedPage: number) {
  const pageSize = TRANSFER_HISTORY_PAGE_SIZE;
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const { transfers, total } = await repo.pageTransfers((page - 1) * pageSize, pageSize);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  if (page > pageCount) return listTransferHistoryUseCase(repo, pageCount);
  return { transfers, total, page, pageCount, pageSize };
}
