import { z } from "zod";
import { idSchema } from "./id";

const blankToNull = (value: unknown) =>
  value === "" || value === undefined ? null : value;

const MAX_LEVEL = 9999;

// A stock level in units ("Stock mínimo", "Stock crítico").
export const stockLevelSchema = (label: string) =>
  z.coerce
    .number(`El ${label} debe ser un número`)
    .int(`El ${label} debe ser un número entero`)
    .min(0, `El ${label} no puede ser negativo`)
    .max(MAX_LEVEL, `${label[0].toUpperCase()}${label.slice(1)} muy grande`);

// Blank = follow the category.
export const optionalStockLevelSchema = (label: string) =>
  z.preprocess(blankToNull, stockLevelSchema(label).nullable()).default(null);

export const CRITICAL_ABOVE_MIN = "El stock crítico debe ser menor al stock mínimo";

// The critical level is a deeper "low": it must stay under the minimum.
export const criticalUnderMin = (min: number, critical: number | null) =>
  critical === null || critical < min;

// One product's row in "Niveles de stock".
export const stockLevelsRowSchema = z.object({
  productId: idSchema,
  minStock: optionalStockLevelSchema("stock mínimo"),
  criticalStock: optionalStockLevelSchema("stock crítico"),
});

export const stockLevelsSchema = z
  .array(stockLevelsRowSchema)
  .min(1, "No hay cambios que guardar")
  .max(1000, "Demasiados cambios a la vez")
  .refine(
    (rows) => new Set(rows.map((r) => r.productId)).size === rows.length,
    "Cada producto debe aparecer una sola vez",
  );

export type StockLevelsRowInput = z.infer<typeof stockLevelsRowSchema>;
