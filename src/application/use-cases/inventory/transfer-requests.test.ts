import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { NewTransferRequest } from "@/domain/entities/receiving";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { InventoryRepository } from "@/domain/repositories/inventory-repository";
import type { ReceivingRepository } from "@/domain/repositories/receiving-repository";
import { createTransferRequestUseCase } from "./transfer-requests";

function setup() {
  const saved: NewTransferRequest[] = [];
  const deps = {
    receiving: {
      createTransferRequest: async (data: NewTransferRequest) => {
        saved.push(data);
        return { id: 12 };
      },
      findTransferRequest: async () => null,
    } as unknown as ReceivingRepository,
    audit: { record: async () => {} } as unknown as AuditRepository,
    inventory: {
      listLocations: async () => [
        { id: 1, name: "Almacén", kind: "warehouse" as const },
        { id: 2, name: "Tienda", kind: "store" as const },
      ],
      listStock: async () => [
        { productId: 5, productName: "Agua San Luis", byLocation: { 1: 30, 2: 0 } },
        { productId: 6, productName: "Galletas", byLocation: { 2: 4 } },
      ],
    } as unknown as InventoryRepository,
  };
  return { deps, saved };
}

describe("createTransferRequestUseCase", () => {
  it("saves the request with its priority when the Almacén has enough", async () => {
    const { deps, saved } = setup();
    await createTransferRequestUseCase(
      deps,
      { toLocationId: 2, priority: "high", note: "", lines: [{ productId: 5, units: 30 }] },
      7,
    );
    assert.equal(saved[0].priority, "high");
    assert.deepEqual(saved[0].lines, [{ productId: 5, units: 30 }]);
  });

  it("refuses to ask for more than the Almacén has", async () => {
    const { deps, saved } = setup();
    await assert.rejects(
      createTransferRequestUseCase(deps, { toLocationId: 2, note: "", lines: [{ productId: 5, units: 31 }] }, 7),
      /solo hay 30 unds/,
    );
    await assert.rejects(
      createTransferRequestUseCase(deps, { toLocationId: 2, note: "", lines: [{ productId: 6, units: 1 }] }, 7),
      /no hay en Almacén-Home/,
    );
    assert.equal(saved.length, 0);
  });

  it("is medium when no priority is given", async () => {
    const { deps, saved } = setup();
    await createTransferRequestUseCase(deps, { toLocationId: 2, note: "", lines: [{ productId: 5, units: 2 }] }, 7);
    assert.equal(saved[0].priority, "medium");
  });
});
