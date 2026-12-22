import { z } from "zod";

// What is printed on units, displays and boxes: short in-house codes (6
// digits), EAN-8, UPC-A (12), EAN-13 (Peru's 775…) or ITF-14 on boxes.
// Blank = the item has no code.
export const barcodeSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || /^\d{6,14}$/.test(value), {
    message: "El código de barras tiene de 6 a 14 dígitos",
  })
  .transform((value) => value || null)
  .nullable()
  .default(null);
