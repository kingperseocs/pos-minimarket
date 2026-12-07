import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Worker } from "@/domain/entities/worker";
import { ValidationError } from "@/domain/errors";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { UpdateWorkerData, WorkerRepository } from "@/domain/repositories/worker-repository";
import { updateWorkerUseCase } from "./manage-workers";

function worker(over: Partial<Worker>): Worker {
  return {
    id: 1, uuid: "u", dni: "45678912", fullName: "JUAN PÉREZ QUISPE", nameSource: "api",
    company: "Seguridad Aeroportuaria", birthDate: "1990-10-02", badgePhotoKey: null, status: "active",
    pendingReason: null, pointsBalance: 0, registeredById: 1, approvedAt: null,
    createdAt: new Date(), ...over,
  };
}

function deps() {
  const workers = [worker({}), worker({ id: 2, dni: "70112233", fullName: "ROSA FLORES RAMOS" })];
  const updates: { id: number; data: UpdateWorkerData }[] = [];
  const events: unknown[] = [];
  return {
    updates,
    events,
    deps: {
      workers: {
        async findById(id: number) { return workers.find((w) => w.id === id) ?? null; },
        async findByDni(dni: string) { return workers.find((w) => w.dni === dni) ?? null; },
        async update(id: number, data: UpdateWorkerData) { updates.push({ id, data }); },
      } as unknown as WorkerRepository,
      audit: { async record(event: unknown) { events.push(event); } } as unknown as AuditRepository,
    },
  };
}

const base = { workerId: 1, dni: "45678912", fullName: "Juan Pérez Quispe", company: "Seguridad Aeroportuaria", birthDate: "1990-10-02" };

describe("updateWorkerUseCase", () => {
  it("changes the company and keeps the RENIEC name", async () => {
    const t = deps();
    await updateWorkerUseCase(t.deps, { ...base, company: "LATAM Airlines" }, 9);
    assert.equal(t.updates[0].data.company, "LATAM Airlines");
    assert.equal(t.updates[0].data.nameSource, "api");
    assert.equal(t.events.length, 1);
  });

  it("a name typed by the admin is marked as typed by hand", async () => {
    const t = deps();
    await updateWorkerUseCase(t.deps, { ...base, fullName: "juan  perez q" }, 9);
    assert.equal(t.updates[0].data.fullName, "JUAN PEREZ Q");
    assert.equal(t.updates[0].data.nameSource, "manual");
  });

  it("refuses a DNI another worker has", async () => {
    const t = deps();
    await assert.rejects(updateWorkerUseCase(t.deps, { ...base, dni: "70112233" }, 9), ValidationError);
    assert.equal(t.updates.length, 0);
  });

  it("adds a badge photo to a worker registered without one", async () => {
    const t = deps();
    const key = "workers/0b6f7a52-3c2e-4b0a-9f4e-1d2c3b4a5f60.webp";
    await updateWorkerUseCase(t.deps, { ...base, badgePhotoKey: key }, 9);
    assert.equal(t.updates[0].data.badgePhotoKey, key);
    assert.equal(t.updates[0].data.nameSource, "api");
  });

  it("refuses a photo key outside the badges folder", async () => {
    const t = deps();
    await assert.rejects(
      updateWorkerUseCase(t.deps, { ...base, badgePhotoKey: "invoices/0b6f7a52-3c2e-4b0a-9f4e-1d2c3b4a5f60.webp" }, 9),
    );
  });

  it("writes nothing when nothing changed", async () => {
    const t = deps();
    await updateWorkerUseCase(t.deps, base, 9);
    assert.equal(t.updates.length, 0);
    assert.equal(t.events.length, 0);
  });
});
