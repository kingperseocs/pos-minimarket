import { and, asc, count, eq, gt, inArray, max, ne, sql } from "drizzle-orm";
import {
  type LocationData,
  type LocationKind,
  locationPhotoUrl,
  type PointLocation,
} from "@/domain/entities/location";
import type { LocationRepository } from "@/domain/repositories/location-repository";
import { db } from "@/infrastructure/db/client";
import { locationPhotos, locations, stockLevels, stockTransfers } from "@/infrastructure/db/schema";

const toNumber = (value: string | null) => (value === null ? null : Number(value));
const toText = (value: number | null) => (value === null ? null : String(value));

function toRow(data: LocationData) {
  return {
    name: data.name,
    kind: data.kind,
    description: data.description,
    address: data.address,
    reference: data.reference,
    mapsUrl: data.mapsUrl,
    latitude: toText(data.latitude),
    longitude: toText(data.longitude),
    machineCode: data.machineCode,
    machineModel: data.machineModel,
    machineChannels: data.machineChannels,
    contactName: data.contactName,
    contactPhone: data.contactPhone,
    restockHours: data.restockHours,
    sortOrder: data.sortOrder,
  };
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function writePhotos(tx: Tx, locationId: number, keys: string[]) {
  await tx.delete(locationPhotos).where(eq(locationPhotos.locationId, locationId));
  if (keys.length > 0) {
    await tx
      .insert(locationPhotos)
      .values(keys.map((imageKey, position) => ({ locationId, imageKey, position })));
  }
}

export class DrizzleLocationRepository implements LocationRepository {
  private async load(ids?: number[]): Promise<PointLocation[]> {
    const where = ids ? inArray(locations.id, ids) : undefined;
    const [rows, photos, stock, transfers] = await Promise.all([
      db
        .select()
        .from(locations)
        .where(where)
        // Almacén, kiosk, machines; then the admin's order and the name.
        .orderBy(asc(locations.kind), asc(locations.sortOrder), asc(locations.name)),
      db
        .select()
        .from(locationPhotos)
        .where(ids ? inArray(locationPhotos.locationId, ids) : undefined)
        .orderBy(asc(locationPhotos.position)),
      db
        .select({
          locationId: stockLevels.locationId,
          units: sql<number>`coalesce(sum(${stockLevels.quantity}), 0)::int`,
          products: count(),
        })
        .from(stockLevels)
        .where(and(gt(stockLevels.quantity, 0), ids ? inArray(stockLevels.locationId, ids) : undefined))
        .groupBy(stockLevels.locationId),
      db
        .select({ locationId: stockTransfers.toLocationId, at: max(stockTransfers.createdAt) })
        .from(stockTransfers)
        .where(ids ? inArray(stockTransfers.toLocationId, ids) : undefined)
        .groupBy(stockTransfers.toLocationId),
    ]);

    return rows.map((row) => {
      const level = stock.find((s) => s.locationId === row.id);
      return {
        id: row.id,
        name: row.name,
        kind: row.kind as LocationKind,
        isActive: row.isActive,
        sortOrder: row.sortOrder,
        description: row.description,
        address: row.address,
        reference: row.reference,
        mapsUrl: row.mapsUrl,
        latitude: toNumber(row.latitude),
        longitude: toNumber(row.longitude),
        machineCode: row.machineCode,
        machineModel: row.machineModel,
        machineChannels: row.machineChannels,
        contactName: row.contactName,
        contactPhone: row.contactPhone,
        restockHours: row.restockHours,
        photos: photos
          .filter((p) => p.locationId === row.id)
          .map((p) => ({ key: p.imageKey, url: locationPhotoUrl(p.imageKey), position: p.position })),
        stockUnits: Number(level?.units ?? 0),
        stockProducts: Number(level?.products ?? 0),
        lastTransferAt: transfers.find((t) => t.locationId === row.id)?.at ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      };
    });
  }

  list() {
    return this.load();
  }

  async findById(id: number) {
    const [location] = await this.load([id]);
    return location ?? null;
  }

  async existsByName(name: string, excludeId?: number) {
    const [row] = await db
      .select({ id: locations.id })
      .from(locations)
      .where(
        and(
          sql`lower(${locations.name}) = lower(${name})`,
          excludeId === undefined ? undefined : ne(locations.id, excludeId),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  async countByKind(kind: LocationKind) {
    const [row] = await db.select({ total: count() }).from(locations).where(eq(locations.kind, kind));
    return row?.total ?? 0;
  }

  async create(data: LocationData, photoKeys: string[]) {
    return db.transaction(async (tx) => {
      const [row] = await tx.insert(locations).values(toRow(data)).returning({ id: locations.id });
      await writePhotos(tx, row.id, photoKeys);
      return row;
    });
  }

  async update(id: number, data: LocationData, photoKeys: string[]) {
    await db.transaction(async (tx) => {
      await tx
        .update(locations)
        .set({ ...toRow(data), updatedAt: new Date() })
        .where(eq(locations.id, id));
      await writePhotos(tx, id, photoKeys);
    });
  }

  async setActive(id: number, isActive: boolean) {
    await db.update(locations).set({ isActive, updatedAt: new Date() }).where(eq(locations.id, id));
  }
}
