import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AuditEventInput } from "@/domain/entities/audit";
import type { LocationData, PointLocation } from "@/domain/entities/location";
import { ValidationError } from "@/domain/errors";
import type { LocationRepository } from "@/domain/repositories/location-repository";
import {
  createLocationUseCase,
  setLocationActiveUseCase,
  updateLocationUseCase,
} from "./manage-locations";

const PHOTO = (n: number) => `locations/0b6f7a52-3c2e-4b0a-9f4e-1d2c3b4a5f6${n}.webp`;

function point(overrides: Partial<PointLocation>): PointLocation {
  return {
    id: 1,
    name: "Almacén",
    kind: "warehouse",
    isActive: true,
    sortOrder: 0,
    description: null,
    address: null,
    reference: null,
    mapsUrl: null,
    latitude: null,
    longitude: null,
    machineCode: null,
    machineModel: null,
    machineChannels: null,
    contactName: null,
    contactPhone: null,
    restockHours: null,
    photos: [],
    stockUnits: 0,
    stockProducts: 0,
    lastTransferAt: null,
    createdAt: new Date("2026-01-01"),
    updatedAt: null,
    ...overrides,
  };
}

function setup(initial: PointLocation[]) {
  const rows = [...initial];
  const events: AuditEventInput[] = [];
  const deleted: string[] = [];
  const repo: LocationRepository = {
    list: async () => rows,
    findById: async (id) => rows.find((r) => r.id === id) ?? null,
    existsByName: async (name, excludeId) =>
      rows.some((r) => r.name.toLowerCase() === name.toLowerCase() && r.id !== excludeId),
    countByKind: async (kind) => rows.filter((r) => r.kind === kind).length,
    create: async (data: LocationData, keys) => {
      const id = rows.length + 1;
      rows.push(point({ ...data, id, photos: keys.map((key, position) => ({ key, url: "", position })) }));
      return { id };
    },
    update: async (id, data, keys) => {
      const i = rows.findIndex((r) => r.id === id);
      rows[i] = { ...rows[i], ...data, photos: keys.map((key, position) => ({ key, url: "", position })) };
    },
    setActive: async (id, isActive) => {
      const row = rows.find((r) => r.id === id)!;
      row.isActive = isActive;
    },
  };
  const deps = {
    locations: repo,
    audit: { record: async (e: AuditEventInput) => void events.push(e) },
    storage: { delete: async (key: string) => void deleted.push(key) },
    now: () => new Date("2026-12-09T15:00:00Z"),
  };
  return { deps, rows, events, deleted };
}

const kiosk = point({ id: 2, name: "Tienda", kind: "store" });

describe("locations", () => {
  it("creates a machine with photos and audits it", async () => {
    const { deps, rows, events } = setup([point({}), kiosk]);
    await createLocationUseCase(
      deps,
      {
        name: "Máquina Senati",
        kind: "vending",
        machineCode: "VM-2207",
        mapsUrl: "https://maps.app.goo.gl/abc",
        photoKeys: [PHOTO(1), PHOTO(2)],
      },
      7,
    );
    assert.equal(rows.at(-1)?.name, "Máquina Senati");
    assert.equal(rows.at(-1)?.photos.length, 2);
    assert.equal(events[0].type, "location_created");
    assert.equal((events[0].payload?.to as { photos: number }).photos, 2);
  });

  it("refuses a second kiosk, a duplicated name and a fourth photo", async () => {
    const { deps } = setup([point({}), kiosk]);
    await assert.rejects(createLocationUseCase(deps, { name: "Otro quiosco", kind: "store" }, 7), ValidationError);
    await assert.rejects(createLocationUseCase(deps, { name: "tienda", kind: "vending" }, 7), ValidationError);
    await assert.rejects(
      createLocationUseCase(
        deps,
        { name: "Real Plaza", kind: "vending", photoKeys: [PHOTO(1), PHOTO(2), PHOTO(3), PHOTO(4)] },
        7,
      ),
    );
  });

  it("drops machine data from a kiosk and checks the coordinates", async () => {
    const { deps, rows } = setup([point({})]);
    await createLocationUseCase(deps, { name: "Quiosco", kind: "store", machineCode: "X1" }, 7);
    assert.equal(rows.at(-1)?.machineCode, null);
    await assert.rejects(createLocationUseCase(deps, { name: "M1", kind: "vending", latitude: "-9.93" }, 7));
  });

  it("renames the kiosk but never changes its kind; removes replaced photos", async () => {
    const machine = point({ id: 3, name: "Senati", kind: "vending", photos: [{ key: PHOTO(1), url: "", position: 0 }] });
    const { deps, rows, events, deleted } = setup([point({}), kiosk, machine]);
    await updateLocationUseCase(deps, { id: 2, name: "Quiosco Aeropuerto", kind: "store" }, 7);
    assert.equal(rows[1].name, "Quiosco Aeropuerto");
    assert.deepEqual(events[0].payload?.from && (events[0].payload.from as { name: string }).name, "Tienda");
    await assert.rejects(updateLocationUseCase(deps, { id: 2, name: "Quiosco Aeropuerto", kind: "vending" }, 7));
    await updateLocationUseCase(deps, { id: 3, name: "Senati", kind: "vending", photoKeys: [PHOTO(2)] }, 7);
    assert.deepEqual(deleted, [PHOTO(1)]);
  });

  it("won't deactivate a machine with stock, nor the kiosk", async () => {
    const machine = point({ id: 3, name: "Senati", kind: "vending", stockUnits: 12 });
    const { deps, events } = setup([point({}), kiosk, machine]);
    await assert.rejects(setLocationActiveUseCase(deps, 3, false, 7), /12 unidades/);
    await assert.rejects(setLocationActiveUseCase(deps, 2, false, 7), ValidationError);
    machine.stockUnits = 0;
    await setLocationActiveUseCase(deps, 3, false, 7);
    assert.equal(events[0].type, "location_deactivated");
  });
});
