import { z } from "zod";
import { isLocationPhotoKey, MAX_LOCATION_PHOTOS } from "@/domain/entities/location";
import { idSchema } from "./id";

const blankToNull = (value: unknown) =>
  value === "" || value === undefined || (typeof value === "string" && value.trim() === "")
    ? null
    : value;

const text = (max: number) => z.preprocess(blankToNull, z.string().trim().max(max).nullable());

const coordinate = (limit: number, label: string) =>
  z.preprocess(
    (value) => (blankToNull(value) === null ? null : Number(String(value).replace(",", "."))),
    z
      .number(`${label} inválida`)
      .min(-limit, `${label} inválida`)
      .max(limit, `${label} inválida`)
      .nullable(),
  );

const locationFields = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del lugar").max(80),
  // The Almacén is created by setup, never from the form (checked by the
  // use cases, which know which kinds already exist).
  kind: z.enum(["warehouse", "store", "vending"], "Elige si es un quiosco o una máquina"),
  description: text(500),
  address: text(200),
  reference: text(200),
  mapsUrl: z.preprocess(
    blankToNull,
    z
      .string()
      .trim()
      .max(500)
      .refine((v) => /^https?:\/\/\S+$/i.test(v), "Pega un enlace que empiece con https://")
      .nullable(),
  ),
  latitude: coordinate(90, "Latitud"),
  longitude: coordinate(180, "Longitud"),
  machineCode: text(80),
  machineModel: text(80),
  machineChannels: z.preprocess(
    (value) => (blankToNull(value) === null ? null : Number(value)),
    z.number().int("Debe ser un número entero").min(1).max(500).nullable(),
  ),
  contactName: text(80),
  contactPhone: text(30),
  restockHours: text(120),
  sortOrder: z.preprocess((v) => (blankToNull(v) === null ? 0 : Number(v)), z.number().int().min(0).max(999)),
  photoKeys: z
    .array(z.string().refine(isLocationPhotoKey, "Foto inválida"))
    .max(MAX_LOCATION_PHOTOS, `Máximo ${MAX_LOCATION_PHOTOS} fotos`)
    .default([]),
});

// Machine data only means something for a machine; the pair of coordinates
// goes together.
function refine<T extends z.infer<typeof locationFields>>(data: T, ctx: z.RefinementCtx) {
  if ((data.latitude === null) !== (data.longitude === null)) {
    ctx.addIssue({ code: "custom", path: ["longitude"], message: "Completa latitud y longitud, o deja ambas vacías" });
  }
  if (new Set(data.photoKeys).size !== data.photoKeys.length) {
    ctx.addIssue({ code: "custom", path: ["photoKeys"], message: "Hay una foto repetida" });
  }
}

const clearMachine = <T extends z.infer<typeof locationFields>>(data: T): T =>
  data.kind === "vending" ? data : { ...data, machineCode: null, machineModel: null, machineChannels: null };

export const locationSchema = locationFields.superRefine(refine).transform(clearMachine);

export const locationUpdateSchema = locationFields
  .extend({ id: idSchema })
  .superRefine(refine)
  .transform(clearMachine);

export type LocationInput = z.infer<typeof locationSchema>;
