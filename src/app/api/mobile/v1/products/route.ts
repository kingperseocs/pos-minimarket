import { revalidateCatalogViews } from "@/actions/revalidate";
import { registerProductFromPhoneUseCase } from "@/application/use-cases/mobile/register-product";
import { recordProductCreatedUseCase } from "@/application/use-cases/products/record-product-created";
import { MAX_PRODUCT_IMAGE_BYTES } from "@/application/use-cases/products/upload-product-image";
import {
  auditRepository,
  categoryRepository,
  presentationRepository,
  productRepository,
} from "@/infrastructure/repositories";
import { imageStorage } from "@/infrastructure/storage";
import { mobileError, mobileJson, mobileRejection, withMobileUser } from "../http";

// Registers a product that was just scanned (multipart: the fields and an
// optional "photo").
export function POST(request: Request) {
  return withMobileUser(request, async (user) => {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return mobileError(400, "invalid_request", "No se entendió el producto enviado.");
    }
    const photo = form.get("photo");
    // Cheap early reject before buffering the whole file.
    if (photo instanceof File && photo.size > MAX_PRODUCT_IMAGE_BYTES) {
      return mobileError(413, "invalid_request", "La foto supera los 2 MB.");
    }

    try {
      const product = await registerProductFromPhoneUseCase(
        {
          products: productRepository,
          categories: categoryRepository,
          presentations: presentationRepository,
          images: imageStorage,
        },
        {
          barcode: form.get("barcode"),
          name: form.get("name"),
          categoryId: form.get("categoryId"),
          priceSale: form.get("priceSale"),
        },
        photo instanceof File ? new Uint8Array(await photo.arrayBuffer()) : null,
      );
      await recordProductCreatedUseCase(
        { products: productRepository, audit: auditRepository },
        product.id,
        { actorId: user.id, client: "App móvil" },
      );
      revalidateCatalogViews();
      return mobileJson(product, 201);
    } catch (error) {
      return mobileRejection(error);
    }
  });
}
