import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ZodError } from "zod";
import { ValidationError } from "@/domain/errors";
import type { CategoryRepository } from "@/domain/repositories/category-repository";
import type { ImageStorage } from "@/domain/repositories/image-storage";
import type { PresentationRepository } from "@/domain/repositories/presentation-repository";
import type {
  CreateProductData,
  ProductRepository,
} from "@/domain/repositories/product-repository";
import { registerProductFromPhoneUseCase } from "./register-product";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const chocolate = { barcode: "7750885004138", name: "Sublime", categoryId: "3", priceSale: "2.50" };

function fakeRepos({ taken = false } = {}) {
  const created: CreateProductData[] = [];
  const stored = new Set<string>();
  const repos = {
    products: {
      create: async (data: CreateProductData) => (created.push(data), 42),
      existsByBarcode: async () => taken,
      isImageInUse: async () => false,
    } as unknown as ProductRepository,
    presentations: { existsByBarcode: async () => false } as unknown as PresentationRepository,
    categories: {
      findById: async (id: number) => ({ id, name: "Dulces", isActive: true, minStock: 5 }),
    } as unknown as CategoryRepository,
    images: {
      put: async (key: string) => void stored.add(key),
      delete: async (key: string) => void stored.delete(key),
    } as unknown as ImageStorage,
  };
  return { created, stored, repos };
}

describe("registerProductFromPhoneUseCase", () => {
  it("creates the product with its photo", async () => {
    const { created, stored, repos } = fakeRepos();
    const result = await registerProductFromPhoneUseCase(repos, chocolate, JPEG);
    assert.deepEqual(result, { id: 42, barcode: "7750885004138" });
    assert.equal(created[0].priceSale, 2.5);
    assert.equal(created[0].imageUrl, `/api/images/${[...stored][0]}`);
  });

  it("works without a photo", async () => {
    const { created, stored, repos } = fakeRepos();
    await registerProductFromPhoneUseCase(repos, chocolate, null);
    assert.equal(created[0].imageUrl, null);
    assert.equal(stored.size, 0);
  });

  it("keeps no photo when the code is already taken", async () => {
    const { created, stored, repos } = fakeRepos({ taken: true });
    await assert.rejects(registerProductFromPhoneUseCase(repos, chocolate, JPEG), ValidationError);
    assert.equal(created.length, 0);
    assert.equal(stored.size, 0);
  });

  it("rejects an incomplete form before storing the photo", async () => {
    const { stored, repos } = fakeRepos();
    for (const bad of [{ priceSale: "0" }, { name: " " }, { categoryId: null }, { barcode: "" }]) {
      await assert.rejects(
        registerProductFromPhoneUseCase(repos, { ...chocolate, ...bad }, JPEG),
        ZodError,
      );
    }
    assert.equal(stored.size, 0);
  });
});
