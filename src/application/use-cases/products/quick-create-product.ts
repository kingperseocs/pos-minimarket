import { z } from "zod";
import { barcodeSchema } from "@/application/validation/barcode";
import { idWithMessage } from "@/application/validation/id";
import type { CategoryRepository } from "@/domain/repositories/category-repository";
import type { PresentationRepository } from "@/domain/repositories/presentation-repository";
import type { ProductRepository } from "@/domain/repositories/product-repository";
import { createProductUseCase } from "./create-product";

// "Código no registrado → crear aquí": the few fields someone holding the
// pack can fill on a phone. The code is the one just scanned; everything
// else (stock levels, content, packaging, IGV) keeps the defaults and the
// admin completes it later from Productos.
export const quickProductSchema = z.object({
  barcode: barcodeSchema.refine((value) => value !== null, {
    message: "Falta el código de barras escaneado",
  }),
  name: z
    .string()
    .trim()
    .min(2, "Escribe el nombre del producto")
    .max(120, "Nombre muy largo"),
  categoryId: idWithMessage("Elige la categoría"),
  priceSale: z.coerce
    .number("El precio debe ser un número")
    .positive("El precio de venta debe ser mayor a 0")
    .max(100_000, "Precio muy grande"),
  imageUrl: z.string().nullable().default(null),
});

export type QuickProductInput = z.input<typeof quickProductSchema>;

export async function quickCreateProductUseCase(
  repos: {
    products: ProductRepository;
    categories: CategoryRepository;
    presentations: PresentationRepository;
  },
  input: unknown,
): Promise<{ id: number; barcode: string }> {
  const data = quickProductSchema.parse(input);
  // The full product rules (code not taken, active category, image from our
  // own storage) are the same as in the admin form.
  const id = await createProductUseCase(repos, {
    name: data.name,
    barcode: data.barcode,
    categoryId: data.categoryId,
    priceSale: data.priceSale,
    priceCost: null,
    imageUrl: data.imageUrl,
  });
  return { id, barcode: data.barcode! };
}
