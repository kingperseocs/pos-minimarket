import { z } from "zod";
import { CATEGORY_ICONS } from "@/domain/entities/category";
import { idSchema } from "./id";
import { CRITICAL_ABOVE_MIN, criticalUnderMin, optionalStockLevelSchema } from "./stock-levels";

const categoryFields = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(40, "Máximo 40 caracteres"),
  // Main category it belongs to; blank = it is a main category.
  parentId: z.preprocess(
    (value) => (value === "" || value === undefined ? null : value),
    idSchema.nullable(),
  ),
  icon: z.enum(CATEGORY_ICONS, "Ícono no válido").nullable().default(null),
  sortOrder: z.coerce
    .number()
    .int("El orden debe ser un número entero")
    .min(0, "El orden no puede ser negativo")
    .max(999)
    .default(0),
  tracksExpiry: z.boolean().default(false),
  expiryWarningDays: z.coerce
    .number()
    .int("Los días deben ser un número entero")
    .min(1, "Avisa con al menos 1 día")
    .max(365, "Máximo 365 días")
    .default(30),
  // Default low-stock threshold for its products (each may set its own).
  minStock: z.coerce
    .number("El stock mínimo debe ser un número")
    .int("El stock mínimo debe ser un número entero")
    .min(0, "El stock mínimo no puede ser negativo")
    .max(9999, "Stock mínimo muy grande")
    .default(5),
  // Default "crítico" level of its products; blank = half the minimum.
  criticalStock: optionalStockLevelSchema("stock crítico"),
  // Default kiosk counter (mostrador) minimum; blank = 1.
  counterMin: optionalStockLevelSchema("mínimo de mostrador"),
});

const criticalIssue = { message: CRITICAL_ABOVE_MIN, path: ["criticalStock"] };
const criticalOk = (c: { minStock: number; criticalStock: number | null }) =>
  criticalUnderMin(c.minStock, c.criticalStock);

export const categorySchema = categoryFields.refine(criticalOk, criticalIssue);

export const categoryUpdateSchema = categoryFields
  .extend({ id: idSchema })
  .refine(criticalOk, criticalIssue);

export type CategoryInput = z.infer<typeof categoryFields>;
