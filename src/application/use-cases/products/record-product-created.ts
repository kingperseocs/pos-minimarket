import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { ProductRepository } from "@/domain/repositories/product-repository";

// Who created a product and at what price: it sells at once, and the Almacén
// can create them too, so the admin must be able to review it.
export async function recordProductCreatedUseCase(
  deps: { products: Pick<ProductRepository, "findById">; audit: Pick<AuditRepository, "record"> },
  productId: number,
  by: { actorId: number; client?: "App móvil" },
  now = new Date(),
) {
  try {
    const product = await deps.products.findById(productId);
    if (!product) return;
    await deps.audit.record({
      type: "product_created",
      actorId: by.actorId,
      payload: {
        productId,
        name: product.name,
        priceSale: product.priceSale,
        ...(product.priceCost !== null ? { priceCost: product.priceCost } : {}),
        categoryName: product.categoryName,
        ...(product.barcode ? { barcode: product.barcode } : {}),
        ...(by.client ? { client: by.client } : {}),
      },
      occurredAt: now,
    });
  } catch (error) {
    // The product already exists: failing now would make them create it twice.
    console.error("No se pudo auditar el producto creado", error);
  }
}
