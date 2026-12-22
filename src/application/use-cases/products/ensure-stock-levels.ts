import { ValidationError } from "@/domain/errors";
import type { CategoryRepository } from "@/domain/repositories/category-repository";
import { effectiveMinStock } from "@/domain/services/stock-alert";
import { CRITICAL_ABOVE_MIN, criticalUnderMin } from "@/application/validation/stock-levels";

// A product's own critical level must stay under its effective minimum,
// which may come from the category.
export async function ensureStockLevels(
  categories: CategoryRepository,
  product: { categoryId: number; minStock: number | null; criticalStock: number | null },
) {
  if (product.criticalStock === null) return;
  const category = await categories.findById(product.categoryId);
  if (!category) throw new ValidationError("La categoría no existe");
  const min = effectiveMinStock(product.minStock, category.minStock);
  if (!criticalUnderMin(min, product.criticalStock)) {
    throw new ValidationError(`${CRITICAL_ABOVE_MIN} (${min})`);
  }
}
