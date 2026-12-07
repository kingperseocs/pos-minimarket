import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterProducts, parseProductFilters } from "./product-filters";

const categories = [
  { id: 1, parentId: null },
  { id: 2, parentId: 1 },
  { id: 3, parentId: null },
];
const products = [
  { id: 10, name: "Crackelet Original", barcode: "7750", description: null, categoryId: 2, isActive: true },
  { id: 11, name: "Inca Kola", barcode: null, description: null, categoryId: 3, isActive: false },
];
const presentations = [{ productId: 11, supplierCode: "IK-500" }];

const run = (params: Record<string, string>) =>
  filterProducts(products, categories, presentations, parseProductFilters(params));

describe("product filters", () => {
  it("a main category includes its subcategories", () => {
    assert.deepEqual(run({ categoria: "1" }).visible.map((p) => p.id), [10]);
  });

  it("keeps the old ?category= links working", () => {
    assert.deepEqual(run({ category: "3" }).visible.map((p) => p.id), [11]);
  });

  it("finds a product by its supplier's code", () => {
    assert.deepEqual(run({ q: "ik-500" }).visible.map((p) => p.id), [11]);
  });

  it("filters by status and reports whether it is filtering", () => {
    assert.deepEqual(run({ estado: "activos" }).visible.map((p) => p.id), [10]);
    assert.equal(run({}).filtering, false);
    assert.equal(run({ categoria: "999" }).filtering, false);
  });
});
