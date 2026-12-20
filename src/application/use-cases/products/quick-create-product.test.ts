import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ZodError } from "zod";
import { ValidationError } from "@/domain/errors";
import type { CategoryRepository } from "@/domain/repositories/category-repository";
import type { PresentationRepository } from "@/domain/repositories/presentation-repository";
import type {
  CreateProductData,
  ProductRepository,
} from "@/domain/repositories/product-repository";
import { quickCreateProductUseCase } from "./quick-create-product";

function fakeRepos({ taken = false } = {}) {
  const created: CreateProductData[] = [];
  const products = {
    async create(data: CreateProductData) {
      created.push(data);
      return 42;
    },
    async existsByBarcode() {
      return taken;
    },
  } as unknown as ProductRepository;
  const presentations = {
    async existsByBarcode() {
      return false;
    },
  } as unknown as PresentationRepository;
  const categories = {
    async findById(id: number) {
      return { id, name: "Lácteos", isActive: true, minStock: 5 };
    },
  } as unknown as CategoryRepository;
  return { created, repos: { products, presentations, categories } };
}

const milk = {
  barcode: "7750885004138",
  name: "Leche Gloria Azul 400 g",
  categoryId: 3,
  priceSale: "4.50",
};

describe("quickCreateProductUseCase", () => {
  it("creates the product with the scanned code and default settings", async () => {
    const { created, repos } = fakeRepos();
    const result = await quickCreateProductUseCase(repos, milk);
    assert.deepEqual(result, { id: 42, barcode: "7750885004138" });
    assert.equal(created.length, 1);
    assert.equal(created[0].name, "Leche Gloria Azul 400 g");
    assert.equal(created[0].barcode, "7750885004138");
    assert.equal(created[0].priceSale, 4.5);
    assert.equal(created[0].priceCost, null);
    assert.equal(created[0].igvAffectation, "10");
    assert.equal(created[0].minStock, null);
  });

  it("requires the scanned code, a name, a category and a price", async () => {
    const { repos } = fakeRepos();
    await assert.rejects(quickCreateProductUseCase(repos, { ...milk, barcode: "" }), ZodError);
    await assert.rejects(quickCreateProductUseCase(repos, { ...milk, name: " " }), ZodError);
    await assert.rejects(quickCreateProductUseCase(repos, { ...milk, categoryId: "" }), ZodError);
    await assert.rejects(quickCreateProductUseCase(repos, { ...milk, priceSale: "0" }), ZodError);
  });

  it("refuses a code that already belongs to another product", async () => {
    const { repos } = fakeRepos({ taken: true });
    await assert.rejects(quickCreateProductUseCase(repos, milk), ValidationError);
  });

  it("only takes images uploaded to our own storage", async () => {
    const { repos } = fakeRepos();
    await assert.rejects(
      quickCreateProductUseCase(repos, { ...milk, imageUrl: "https://evil.example/x.jpg" }),
      ZodError,
    );
  });
});
