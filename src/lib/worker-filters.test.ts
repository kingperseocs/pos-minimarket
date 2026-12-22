import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WorkerStatus } from "@/domain/entities/worker";
import { filterWorkers, isFilteringWorkers, parseWorkerFilters } from "./worker-filters";

const workers = [
  { id: 1, fullName: "JUAN PÉREZ QUISPE", dni: "45678912", company: "Seguridad Aeroportuaria", status: "active" as WorkerStatus },
  { id: 2, fullName: "ROSA FLORES RAMOS", dni: "70112233", company: "LATAM Airlines", status: "suspended" as WorkerStatus },
];
const run = (params: Record<string, string>) => filterWorkers(workers, parseWorkerFilters(params)).map((w) => w.id);

describe("worker filters", () => {
  it("searches the full name (no accents) or the DNI", () => {
    assert.deepEqual(run({ q: "juan perez" }), [1]);
    assert.deepEqual(run({ q: "7011" }), [2]);
  });

  it("filters by company and status", () => {
    assert.deepEqual(run({ empresa: "latam" }), [2]);
    assert.deepEqual(run({ status: "active" }), [1]);
    assert.deepEqual(run({ status: "pending" }), [1, 2]);
  });

  it("knows when something is filtered", () => {
    assert.equal(isFilteringWorkers(parseWorkerFilters({})), false);
    assert.equal(isFilteringWorkers(parseWorkerFilters({ empresa: "x" })), true);
  });
});
