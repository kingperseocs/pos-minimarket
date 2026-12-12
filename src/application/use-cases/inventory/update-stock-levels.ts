import { ValidationError } from "@/domain/errors";
import type { CategoryRepository } from "@/domain/repositories/category-repository";
import type { ProductRepository } from "@/domain/repositories/product-repository";
import { effectiveMinStock } from "@/domain/services/stock-alert";
import {
  CRITICAL_ABOVE_MIN,
  criticalUnderMin,
  stockLevelsSchema,
} from "@/application/validation/stock-levels";

// "Niveles de stock": the minimum and critical level of many products,
// saved together. Nothing is saved if any row is wrong.
export async function updateStockLevelsUseCase(
  repos: { products: ProductRepository; categories: CategoryRepository },
  input: unknown,
) {
  const rows = stockLevelsSchema.parse(input);
  const [products, categories] = await Promise.all([
    repos.products.findAll(),
    // Inactive ones too: their products keep following them.
    repos.categories.findAllWithCounts(),
  ]);
  const productById = new Map(products.map((p) => [p.id, p]));
  const categoryMin = new Map(categories.map((c) => [c.id, c.minStock]));

  for (const row of rows) {
    const product = productById.get(row.productId);
    if (!product) throw new ValidationError("Uno de los productos ya no existe");
    const min = effectiveMinStock(row.minStock, categoryMin.get(product.categoryId) ?? product.minStock);
    if (!criticalUnderMin(min, row.criticalStock)) {
      throw new ValidationError(`${product.name}: ${CRITICAL_ABOVE_MIN} (${min})`);
    }
  }

  await repos.products.updateStockLevels(rows);
  return rows.length;
}
