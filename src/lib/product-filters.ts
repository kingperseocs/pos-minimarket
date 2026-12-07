// Filters of the products table (?q, ?categoria, ?estado). The page and the
// Excel export use the same ones, so the file has exactly the rows on screen.

import { categoryAndChildren } from "@/domain/services/categories";
import {
  matchesQuery,
  matchesStatus,
  paramText,
  parseId,
  parseStatus,
  type StatusFilter,
} from "./table-filters";

export interface ProductFilters {
  q: string;
  categoryId: number | null;
  status: StatusFilter | null;
}

export function parseProductFilters(params: Record<string, unknown>): ProductFilters {
  return {
    q: paramText(params.q),
    // ?category= is the old name, kept for links made before.
    categoryId: parseId(params.categoria ?? params.category),
    status: parseStatus(params.estado),
  };
}

type FilterableProduct = {
  id: number;
  name: string;
  barcode: string | null;
  description: string | null;
  categoryId: number;
  isActive: boolean;
};

// Unknown category ids (stale link, deleted row) show everything; a main
// category includes its subcategories. The search also finds a product by
// its suppliers' codes (presentations).
export function filterProducts<P extends FilterableProduct>(
  products: P[],
  categories: { id: number; parentId: number | null }[],
  presentations: { productId: number; supplierCode: string | null }[],
  filters: ProductFilters,
): { visible: P[]; filtering: boolean; categoryId: number | null } {
  const selected = categories.find((c) => c.id === filters.categoryId) ?? null;
  const inCategory = selected ? categoryAndChildren(categories, selected.id) : null;
  const codesOf = (productId: number) =>
    presentations.filter((x) => x.productId === productId).map((x) => x.supplierCode);
  const filtering = filters.q !== "" || selected !== null || filters.status !== null;
  const visible = products.filter(
    (p) =>
      (inCategory === null || inCategory.has(p.categoryId)) &&
      matchesStatus(filters.status, p.isActive) &&
      matchesQuery(filters.q, p.name, p.barcode, p.description, ...codesOf(p.id)),
  );
  return { visible, filtering, categoryId: selected?.id ?? null };
}
