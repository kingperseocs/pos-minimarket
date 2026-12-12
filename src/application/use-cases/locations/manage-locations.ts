import { displayLocationName } from "@/domain/services/location-display";
import type { AuditEventType } from "@/domain/entities/audit";
import {
  type LocationData,
  LOCATION_PHOTO_PREFIX,
  type PointLocation,
} from "@/domain/entities/location";
import { ValidationError } from "@/domain/errors";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { ImageStorage } from "@/domain/repositories/image-storage";
import type { LocationRepository } from "@/domain/repositories/location-repository";
import { storeUploadedImage } from "@/application/use-cases/products/upload-product-image";
import { locationSchema, locationUpdateSchema } from "@/application/validation/location";

export type LocationDeps = {
  locations: LocationRepository;
  audit: Pick<AuditRepository, "record">;
  storage: Pick<ImageStorage, "delete">;
  now?: () => Date;
};

export function uploadLocationPhotoUseCase(storage: ImageStorage, bytes: Uint8Array) {
  return storeUploadedImage(storage, bytes, LOCATION_PHOTO_PREFIX);
}

export function listLocationsUseCase(repo: LocationRepository) {
  return repo.list();
}

// What the audit log shows of a location (no photo keys: just how many).
function snapshot(data: LocationData & { photoKeys?: string[] }, photos: number) {
  return {
    name: data.name,
    kind: data.kind,
    description: data.description,
    address: data.address,
    reference: data.reference,
    mapsUrl: data.mapsUrl,
    latitude: data.latitude,
    longitude: data.longitude,
    machineCode: data.machineCode,
    machineModel: data.machineModel,
    machineChannels: data.machineChannels,
    contactName: data.contactName,
    contactPhone: data.contactPhone,
    restockHours: data.restockHours,
    photos,
  };
}

const sameData = (a: LocationData, b: LocationData) =>
  JSON.stringify(snapshot(a, 0)) === JSON.stringify(snapshot(b, 0)) && a.sortOrder === b.sortOrder;

async function record(deps: LocationDeps, type: AuditEventType, actorId: number, payload: Record<string, unknown>) {
  await deps.audit.record({ type, actorId, payload, occurredAt: deps.now?.() ?? new Date() });
}

// Photos no longer used are removed from the bucket; a failure only leaves
// an orphan file, never breaks the save.
async function dropPhotos(deps: LocationDeps, keys: string[]) {
  for (const key of keys) {
    try {
      await deps.storage.delete(key);
    } catch (error) {
      console.error("No se pudo borrar la foto", key, error);
    }
  }
}

export async function createLocationUseCase(deps: LocationDeps, input: unknown, actorId: number) {
  const { photoKeys, ...data } = locationSchema.parse(input);
  if (data.kind === "warehouse") throw new ValidationError("Almacén-Home ya existe: no se crea otro");
  if (data.kind === "store" && (await deps.locations.countByKind("store")) > 0) {
    throw new ValidationError("Ya hay un quiosco con caja. Las demás ubicaciones son máquinas expendedoras");
  }
  if (await deps.locations.existsByName(data.name)) {
    throw new ValidationError(`Ya existe una ubicación llamada «${data.name}»`);
  }
  const { id } = await deps.locations.create(data, photoKeys);
  await record(deps, "location_created", actorId, {
    locationId: id,
    from: null,
    to: snapshot(data, photoKeys.length),
  });
  return { id };
}

export async function updateLocationUseCase(deps: LocationDeps, input: unknown, actorId: number) {
  const { id, photoKeys, ...data } = locationUpdateSchema.parse(input);
  const current = await deps.locations.findById(id);
  if (!current) throw new ValidationError("La ubicación no existe");
  // The Almacén and the kiosk keep their kind (stock and the till rely on
  // it); a machine can't become a second kiosk or the Almacén.
  if (data.kind !== current.kind) {
    if (current.kind !== "vending" || data.kind !== "vending") {
      throw new ValidationError(
        current.kind === "vending"
          ? "Una máquina expendedora no puede pasar a ser quiosco ni Almacén-Home"
          : `El tipo de «${current.name}» no se puede cambiar`,
      );
    }
  }
  if (await deps.locations.existsByName(data.name, id)) {
    throw new ValidationError(`Ya existe una ubicación llamada «${data.name}»`);
  }
  const before = current.photos.map((p) => p.key);
  await deps.locations.update(id, data, photoKeys);
  await dropPhotos(deps, before.filter((key) => !photoKeys.includes(key)));

  const photosChanged = JSON.stringify(before) !== JSON.stringify(photoKeys);
  if (!sameData(current, data) || photosChanged) {
    await record(deps, "location_updated", actorId, {
      locationId: id,
      from: snapshot(current, before.length),
      to: snapshot(data, photoKeys.length),
    });
  }
}

export async function setLocationActiveUseCase(
  deps: LocationDeps,
  id: number,
  isActive: boolean,
  actorId: number,
) {
  const location: PointLocation | null = await deps.locations.findById(id);
  if (!location) throw new ValidationError("La ubicación no existe");
  if (location.isActive === isActive) return;
  if (!isActive) {
    if (location.kind !== "vending") {
      throw new ValidationError(`«${displayLocationName(location.name)}» no se puede desactivar: el sistema la necesita`);
    }
    if (location.stockUnits > 0) {
      throw new ValidationError(
        `«${displayLocationName(location.name)}» todavía tiene ${location.stockUnits} ${location.stockUnits === 1 ? "unidad" : "unidades"}. Regrésalas a Almacén-Home o véndelas antes de desactivarla`,
      );
    }
  }
  await deps.locations.setActive(id, isActive);
  await record(deps, isActive ? "location_reactivated" : "location_deactivated", actorId, {
    locationId: id,
    name: location.name,
  });
}
