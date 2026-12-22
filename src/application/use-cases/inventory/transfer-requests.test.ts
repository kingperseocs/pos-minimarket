import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { NewTransferRequest } from "@/domain/entities/receiving";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { InventoryRepository } from "@/domain/repositories/inventory-repository";
import type { PresentationRepository } from "@/domain/repositories/presentation-repository";
import type { ReceivingRepository } from "@/domain/repositories/receiving-repository";
import { cancelTransferRequestUseCase, createTransferRequestUseCase } from "./transfer-requests";

const ADMIN = { id: 7, isAdmin: true };
const CASHIER = { id: 9, isAdmin: false };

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
    presentations: {
      findById: async (id: number) =>
        ({
          7: { id: 7, productId: 5, name: "Paquete x6", unitsTotal: 6, isActive: true },
          8: { id: 8, productId: 5, name: "Caja", unitsTotal: 24, isActive: false },
          9: { id: 9, productId: 6, name: "Caja", unitsTotal: 12, isActive: true },
        })[id] ?? null,
    } as unknown as PresentationRepository,
  };
  return { deps, saved };
}

describe("createTransferRequestUseCase", () => {
  it("saves the request with its priority when the Almacén has enough", async () => {
    const { deps, saved } = setup();
    await createTransferRequestUseCase(
      deps,
      { toLocationId: 2, priority: "high", note: "", lines: [{ productId: 5, quantity: 30 }] },
      ADMIN,
    );
    assert.equal(saved[0].priority, "high");
    assert.deepEqual(saved[0].lines, [{ productId: 5, presentationId: null, quantity: null, units: 30 }]);
  });

  it("refuses to ask for more than the Almacén has", async () => {
    const { deps, saved } = setup();
    await assert.rejects(
      createTransferRequestUseCase(deps, { toLocationId: 2, note: "", lines: [{ productId: 5, quantity: 31 }] }, ADMIN),
      /solo hay 30 unds/,
    );
    await assert.rejects(
      createTransferRequestUseCase(deps, { toLocationId: 2, note: "", lines: [{ productId: 6, quantity: 1 }] }, ADMIN),
      /no hay en Almacén-Home/,
    );
    assert.equal(saved.length, 0);
  });

  it("is medium when no priority is given", async () => {
    const { deps, saved } = setup();
    await createTransferRequestUseCase(deps, { toLocationId: 2, note: "", lines: [{ productId: 5, quantity: 2 }] }, ADMIN);
    assert.equal(saved[0].priority, "medium");
  });

  it("works out the units of a pack on the server and keeps how it was asked", async () => {
    const { deps, saved } = setup();
    await createTransferRequestUseCase(
      deps,
      {
        toLocationId: 2,
        note: "",
        lines: [
          { productId: 5, presentationId: 7, quantity: 2 },
          { productId: 5, presentationId: 7, quantity: 1 },
          { productId: 5, quantity: 3 },
        ],
      },
      ADMIN,
    );
    assert.deepEqual(saved[0].lines, [
      { productId: 5, presentationId: 7, quantity: 3, units: 18 },
      { productId: 5, presentationId: null, quantity: null, units: 3 },
    ]);
  });

  it("checks the Almacén against the units of every pack of the product together", async () => {
    const { deps, saved } = setup();
    await assert.rejects(
      createTransferRequestUseCase(
        deps,
        { toLocationId: 2, note: "", lines: [{ productId: 5, presentationId: 7, quantity: 5 }, { productId: 5, quantity: 1 }] },
        ADMIN,
      ),
      /solo hay 30 unds/,
    );
    assert.equal(saved.length, 0);
  });

  it("refuses a pack of another product, an inactive or a missing one", async () => {
    const { deps, saved } = setup();
    for (const presentationId of [9, 8, 99]) {
      await assert.rejects(
        createTransferRequestUseCase(
          deps,
          { toLocationId: 2, note: "", lines: [{ productId: 5, presentationId, quantity: 1 }] },
          ADMIN,
        ),
        /presentación/,
      );
    }
    assert.equal(saved.length, 0);
  });
});

describe("the cashier asks too", () => {
  it("always for the kiosk, whatever the browser sent", async () => {
    const { deps, saved } = setup();
    await createTransferRequestUseCase(
      deps,
      { toLocationId: 99, note: "", lines: [{ productId: 5, quantity: 2 }] },
      CASHIER,
    );
    assert.equal(saved[0].toLocationId, 2);
    assert.equal(saved[0].actorId, 9);
  });

  it("cancels only their own requests", async () => {
    const cancelled: number[] = [];
    const deps = (requestedById: number) => ({
      receiving: {
        findTransferRequest: async () => ({ id: 4, requestedById, status: "pending" }),
        cancelTransferRequest: async (id: number) => {
          cancelled.push(id);
        },
      } as unknown as ReceivingRepository,
      audit: { record: async () => {} } as unknown as AuditRepository,
    });
    await assert.rejects(cancelTransferRequestUseCase(deps(7), 4, CASHIER), /tus propios pedidos/);
    assert.deepEqual(cancelled, []);
    await cancelTransferRequestUseCase(deps(9), 4, CASHIER);
    await cancelTransferRequestUseCase(deps(9), 4, ADMIN);
    assert.deepEqual(cancelled, [4, 4]);
  });
});
