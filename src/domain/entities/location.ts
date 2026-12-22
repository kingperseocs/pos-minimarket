import { LOCATION_KIND_LABELS, type LocationKind } from "./inventory";

// "Ubicaciones": the Almacén plus every place that sells (the kiosk at the
// airport, the vending machines in the city), with photos and how to get
// there. Stock and transfers already work per location (see inventory.ts).

export { LOCATION_KIND_LABELS, isPointOfSale, type LocationKind } from "./inventory";

export const MAX_LOCATION_PHOTOS = 3;
export const LOCATION_PHOTO_PREFIX = "locations/";

const PHOTO_KEY = /^locations\/[0-9a-f-]{36}\.(?:jpg|png|webp)$/;

export const isLocationPhotoKey = (key: string) => PHOTO_KEY.test(key);
export const locationPhotoUrl = (key: string) => `/api/images/${key}`;

export interface LocationPhoto {
  key: string;
  url: string;
  position: number;
}

export interface LocationDetails {
  description: string | null;
  address: string | null;
  reference: string | null;
  mapsUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  machineCode: string | null;
  machineModel: string | null;
  machineChannels: number | null;
  contactName: string | null;
  contactPhone: string | null;
  restockHours: string | null;
}

export interface PointLocation extends LocationDetails {
  id: number;
  name: string;
  kind: LocationKind;
  isActive: boolean;
  sortOrder: number;
  photos: LocationPhoto[];
  // What is there right now.
  stockUnits: number;
  stockProducts: number;
  lastTransferAt: Date | null;
  createdAt: Date;
  updatedAt: Date | null;
}

export interface LocationData extends LocationDetails {
  name: string;
  kind: LocationKind;
  sortOrder: number;
}

export const LOCATION_KIND_SHORT: Record<LocationKind, string> = {
  warehouse: "Almacén-Home",
  store: "Quiosco",
  vending: "Máquina",
};

export const kindLabel = (kind: LocationKind) => LOCATION_KIND_LABELS[kind];

// "Cómo llegar": the saved Maps link, else a search on the coordinates.
export function directionsUrl(location: Pick<LocationDetails, "mapsUrl" | "latitude" | "longitude" | "address">) {
  if (location.mapsUrl) return location.mapsUrl;
  if (location.latitude !== null && location.longitude !== null) {
    return `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`;
  }
  if (location.address) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${location.address}, Huánuco`)}`;
  }
  return null;
}

// Coordinates inside a Google Maps link: ".../@-9.9306,-76.2422,17z",
// "?q=-9.93,-76.24", "?query=…" or "!3d-9.93!4d-76.24". Null when absent.
export function coordinatesFromMapsUrl(url: string): { latitude: number; longitude: number } | null {
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i,
  ];
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (!match) continue;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) {
      return { latitude: round6(latitude), longitude: round6(longitude) };
    }
  }
  return null;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
