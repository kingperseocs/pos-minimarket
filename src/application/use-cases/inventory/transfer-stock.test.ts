import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { NewStockTransfer } from "@/domain/entities/receiving";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { InventoryRepository } from "@/domain/repositories/inventory-repository";
import type { PresentationRepository } from "@/domain/repositories/presentation-repository";
import type { ReceivingRepository } from "@/domain/repositories/receiving-repository";
import { transferStockUseCase } from "./transfer-stock";

// Only active locations are listed (as the real repository does).
const locations = [
  { id: 1, name: "Almacén", kind: "warehouse" as const },
  { id: 2, name: "Tienda", kind: "store" as const },
  { id: 3, name: "Máquina Senati", kind: "vending" as const },
];

function setup() {
  const saved: NewStockTransfer[] = [];
  const repos = {
    receiving: {
      createTransfer: async (data: NewStockTransfer) => {
        saved.push(data);
        return { id: 9 };
      },
    } as unknown as ReceivingRepository,
    inventory: {
      listLocations: async () => locations,
      listStock: async () => [{ productId: 5, productName: "Agua", byLocation: { 1: 40 } }],
    } as unknown as InventoryRepository,
    presentations: { listAll: async () => [] } as unknown as PresentationRepository,
    audit: { record: async () => {} } as unknown as AuditRepository,
  };
  return { repos, saved };
}

const line = { productId: 5, presentationId: null, quantity: 6, captureSource: "manual" };

describe("transferStockUseCase", () => {
  it("takes units to a vending machine", async () => {
    const { repos, saved } = setup();
    await transferStockUseCase(repos, { toLocationId: 3, note: "", lines: [line] }, 7);
    assert.equal(saved[0].toLocationId, 3);
    assert.equal(saved[0].lines[0].units, 6);
  });

  it("goes to the kiosk when no destination is sent", async () => {
    const { repos, saved } = setup();
    await transferStockUseCase(repos, { note: "", lines: [line] }, 7);
    assert.equal(saved[0].toLocationId, 2);
  });

  it("closes several requests with one transfer, once each (old requestId too)", async () => {
    const { repos, saved } = setup();
    await transferStockUseCase(
      repos,
      { toLocationId: 2, requestIds: [3, 4, 3], requestId: 2, note: "", lines: [line] },
      7,
    );
    assert.deepEqual(saved[0].requestIds, [3, 4, 2]);
  });

  it("sends no request when there is none", async () => {
    const { repos, saved } = setup();
    await transferStockUseCase(repos, { note: "", lines: [line] }, 7);
    assert.deepEqual(saved[0].requestIds, []);
  });

  it("refuses the Almacén itself or an inactive point", async () => {
    const { repos } = setup();
    await assert.rejects(transferStockUseCase(repos, { toLocationId: 1, note: "", lines: [line] }, 7), /punto de venta/);
    await assert.rejects(transferStockUseCase(repos, { toLocationId: 44, note: "", lines: [line] }, 7), /punto de venta/);
  });
});
