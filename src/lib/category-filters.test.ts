import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterCategories, parseCategoryFilters } from "./category-filters";

const category = (over: Partial<Parameters<typeof filterCategories>[0][number]> & { id: number; name: string }) => ({
  parentId: null,
  isActive: true,
  productCount: 0,
  activeProductCount: 0,
  suppliers: [],
  ...over,
});

const categories = [
  category({ id: 1, name: "Galletas", suppliers: [{ id: 7, name: "Alicorp" }] }),
  category({ id: 2, name: "Galletas saladas", parentId: 1, productCount: 3, activeProductCount: 3 }),
  category({ id: 3, name: "Bebidas", isActive: false }),
];

const run = (params: Record<string, string>) =>
  filterCategories(categories, parseCategoryFilters(params)).tree.categories.map((c) => c.id);

describe("category filters", () => {
  it("a subcategory is delivered by its main category's suppliers", () => {
    assert.deepEqual(run({ proveedor: "7" }), [1, 2]);
  });

  it("a main category counts its subcategories' products", () => {
    assert.deepEqual(run({ productos: "con" }), [1, 2]);
    assert.deepEqual(run({ productos: "sin" }), [3]);
  });

  it("a matching subcategory keeps its main category as context", () => {
    const { tree } = filterCategories(categories, parseCategoryFilters({ q: "saladas" }));
    assert.deepEqual(tree.categories.map((c) => c.id), [1, 2]);
    assert.deepEqual([...tree.contextIds], [1]);
  });

  it("ignores unknown values and reports whether it is filtering", () => {
    assert.equal(parseCategoryFilters({ productos: "otro" }).products, "");
    assert.equal(filterCategories(categories, parseCategoryFilters({})).filtering, false);
    assert.deepEqual(run({ estado: "inactivos" }), [3]);
  });
});
