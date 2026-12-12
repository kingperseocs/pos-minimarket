// Filters of the Ubicaciones cards (?q, ?tipo, ?estado). The page and the
// Excel export use the same ones, so the file has exactly what is on screen.

import type { LocationKind, PointLocation } from "@/domain/entities/location";
import { matchesQuery, matchesStatus, paramText, parseStatus, type StatusFilter } from "./table-filters";

const KINDS: LocationKind[] = ["store", "vending", "warehouse"];

export const LOCATION_KIND_FILTER_OPTIONS = [
  { value: "store", label: "Quiosco" },
  { value: "vending", label: "Máquinas expendedoras" },
  { value: "warehouse", label: "Almacén-Home" },
];

export interface LocationFilters {
  q: string;
  kind: LocationKind | null;
  status: StatusFilter | null;
}

export function parseLocationFilters(params: Record<string, unknown>): LocationFilters {
  const kind = paramText(params.tipo) as LocationKind;
  return {
    q: paramText(params.q),
    kind: KINDS.includes(kind) ? kind : null,
    status: parseStatus(params.estado),
  };
}

export const isFilteringLocations = (f: LocationFilters) => f.q !== "" || f.kind !== null || f.status !== null;

export function filterLocations(locations: PointLocation[], filters: LocationFilters) {
  return locations.filter(
    (l) =>
      matchesQuery(filters.q, l.name, l.address, l.reference, l.machineCode, l.contactName) &&
      (filters.kind === null || l.kind === filters.kind) &&
      matchesStatus(filters.status, l.isActive),
  );
}
