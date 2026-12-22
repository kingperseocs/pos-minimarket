import type { LocationData, LocationKind, PointLocation } from "../entities/location";

export interface LocationRepository {
  // Every location (active or not) with its photos and current stock.
  list(): Promise<PointLocation[]>;
  findById(id: number): Promise<PointLocation | null>;
  existsByName(name: string, excludeId?: number): Promise<boolean>;
  countByKind(kind: LocationKind): Promise<number>;
  create(data: LocationData, photoKeys: string[]): Promise<{ id: number }>;
  // Replaces the photos in the given order (position 0 = cover).
  update(id: number, data: LocationData, photoKeys: string[]): Promise<void>;
  setActive(id: number, isActive: boolean): Promise<void>;
}
