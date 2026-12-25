import type { CategoryRepository } from "@/domain/repositories/category-repository";
import type { ImageStorage } from "@/domain/repositories/image-storage";
import type { PresentationRepository } from "@/domain/repositories/presentation-repository";
import type { ProductRepository } from "@/domain/repositories/product-repository";
import { discardProductImageUseCase } from "@/application/use-cases/products/discard-product-image";
import {
  quickCreateProductUseCase,
  quickProductSchema,
} from "@/application/use-cases/products/quick-create-product";
import { uploadProductImageUseCase } from "@/application/use-cases/products/upload-product-image";

// "Código no registrado" from the phone app: the same short form and rules as
// the web's, with the photo in the same request so a dropped connection
// can't leave a photo without its product.
export async function registerProductFromPhoneUseCase(
  repos: {
    products: ProductRepository;
    categories: CategoryRepository;
    presentations: PresentationRepository;
    images: ImageStorage;
  },
  input: { barcode: unknown; name: unknown; categoryId: unknown; priceSale: unknown },
  photo: Uint8Array | null,
) {
  // Mistakes in the form are found before storing anything.
  quickProductSchema.parse(input);
  const imageUrl = photo ? (await uploadProductImageUseCase(repos.images, photo)).url : null;
  try {
    return await quickCreateProductUseCase(repos, { ...input, imageUrl });
  } catch (error) {
    if (imageUrl) {
      // The original problem is the one to report.
      await discardProductImageUseCase(repos, imageUrl).catch((e) =>
        console.error("Unused product photo not deleted", e),
      );
    }
    throw error;
  }
}
