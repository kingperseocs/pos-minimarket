// Filters of the categories table (?q, ?proveedor, ?productos, ?estado).
// The page and the Excel export use the same ones.

import {
  categoryTotals,
  filterCategoryTree,
  inheritedSuppliers,
} from "@/domain/services/categories";
import {
  matchesQuery,
  matchesStatus,
  paramText,
  parseId,
  parseStatus,
  type StatusFilter,
} from "./table-filters";

export interface CategoryFilters {
  q: string;
  supplierId: number | null;
  // "con" = with products, "sin" = without, "" = both.
  products: "" | "con" | "sin";
  status: StatusFilter | null;
}

export function parseCategoryFilters(params: Record<string, unknown>): CategoryFilters {
  const products = paramText(params.productos);
  return {
    q: paramText(params.q),
    supplierId: parseId(params.proveedor),
    products: products === "con" || products === "sin" ? products : "",
    status: parseStatus(params.estado),
  };
}

type FilterableCategory = {
  id: number;
  name: string;
  parentId: number | null;
  isActive: boolean;
  productCount: number;
  activeProductCount: number;
  suppliers: { id: number; name: string }[];
};

// A main category counts its subcategories' products; a subcategory is
// delivered by its main category's suppliers too. Matching subcategories
// keep their main category as context (contextIds).
export function filterCategories<C extends FilterableCategory>(categories: C[], filters: CategoryFilters) {
  const totals = categoryTotals(categories);
  const inherited = inheritedSuppliers<{ id: number; name: string }, C>(categories);
  const deliveredBy = (c: C, supplierId: number) =>
    c.suppliers.some((s) => s.id === supplierId) ||
    (inherited.get(c.id) ?? []).some((s) => s.id === supplierId);
  const productsOf = (id: number) => totals.get(id)?.products ?? 0;
  const filtering =
    filters.q !== "" || filters.supplierId !== null || filters.products !== "" || filters.status !== null;
  const tree = filterCategoryTree(
    categories,
    (c) =>
      matchesQuery(filters.q, c.name) &&
      (filters.supplierId === null || deliveredBy(c, filters.supplierId)) &&
      (filters.products === "con"
        ? productsOf(c.id) > 0
        : filters.products === "sin"
          ? productsOf(c.id) === 0
          : true) &&
      matchesStatus(filters.status, c.isActive),
  );
  return { tree, filtering, totals, inherited };
}
