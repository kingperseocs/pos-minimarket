import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CategoryRepository } from "@/domain/repositories/category-repository";
import type { ProductStock } from "@/domain/entities/inventory";
import type { Presentation } from "@/domain/entities/presentation";
import type { Supplier } from "@/domain/entities/supplier";
import type { Product } from "@/domain/entities/product";
import { getStockCatalogUseCase } from "./get-stock-catalog";

const product = (data: Partial<Product>) =>
  ({
    id: 1,
    name: "Galleta",
    barcode: "7750885004138",
    imageUrl: "/api/images/products/a.webp",
    categoryId: 4,
    categoryName: "Galletas",
    categoryIcon: "galletas",
    priceSale: 98.76,
    priceCost: 54.32,
    tracksExpiry: true,
    trackStock: true,
    minStock: 6,
    criticalStock: 3,
    isActive: true,
    ...data,
  }) as Product;

const presentation = (data: Partial<Presentation>) =>
  ({ id: 9, productId: 1, name: "Caja", unitsTotal: 24, barcode: null, isActive: true, ...data }) as Presentation;

const catalog = () =>
  getStockCatalogUseCase({
      inventory: {
        listLocations: async () => [
          { id: 1, name: "Almacén", kind: "warehouse" as const },
          { id: 2, name: "Tienda", kind: "store" as const },
        ],
        listStock: async () => [{ productId: 1, byLocation: { 1: 24 } } as unknown as ProductStock],
      },
      products: { findAll: async () => [product({}), product({ id: 2, isActive: false })] },
      presentations: {
        listAll: async () => [
          presentation({}),
          presentation({ id: 10, isActive: false }),
          presentation({ id: 11, productId: 2 }),
        ],
      },
      categories: {
        findActive: async () => [
          { id: 4, name: "Galletas", parentId: null, icon: "galletas", minStock: 6 },
        ],
      } as unknown as CategoryRepository,
      suppliers: {
        findAll: async () =>
          [
            { id: 1, tradeName: "Backus", businessName: "UCP Backus SAA", deliveryDays: [1, 4], isActive: true, phone: "999" },
            { id: 2, tradeName: null, businessName: "Field SAC", deliveryDays: [], isActive: true },
            { id: 3, tradeName: "Cerrado", businessName: "X", deliveryDays: [], isActive: false },
          ] as unknown as Supplier[],
      },
  });

describe("getStockCatalogUseCase", () => {
  it("lists active products with their units at every place", async () => {
    const { products, locations, categories } = await catalog();
    assert.deepEqual(categories, [
      { id: 4, name: "Galletas", parentId: null, icon: "galletas" },
    ]);
    assert.deepEqual(locations.map((l) => l.name), ["Almacén-Home", "Corpac-Hco"]);
    assert.deepEqual(products.map((p) => p.id), [1]);
    assert.deepEqual(products[0].stock, [
      { locationId: 1, units: 24 },
      { locationId: 2, units: 0 },
    ]);
  });

  it("leaves out inactive presentations and those of inactive products", async () => {
    assert.deepEqual((await catalog()).presentations.map((p) => p.id), [9]);
  });

  it("lists active suppliers by the name the staff knows, nothing else", async () => {
    assert.deepEqual((await catalog()).suppliers, [
      { id: 1, name: "Backus", deliveryDays: [1, 4] },
      { id: 2, name: "Field SAC", deliveryDays: [] },
    ]);
  });

  it("never sends prices or costs", async () => {
    const json = JSON.stringify(await catalog());
    assert.doesNotMatch(json, /price|cost|98\.76|54\.32/i);
  });
});
