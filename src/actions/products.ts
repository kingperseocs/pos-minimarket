"use server";

import { revalidatePath } from "next/cache";
import { createProductUseCase } from "@/application/use-cases/products/create-product";
import { recordProductCreatedUseCase } from "@/application/use-cases/products/record-product-created";
import { quickCreateProductUseCase } from "@/application/use-cases/products/quick-create-product";
import { listActiveCategoriesUseCase } from "@/application/use-cases/categories/list-categories";
import {
  createPresentationUseCase,
  setPresentationActiveUseCase,
  updatePresentationUseCase,
} from "@/application/use-cases/products/save-presentation";
import { setProductActiveUseCase } from "@/application/use-cases/products/set-product-active";
import { updateProductUseCase } from "@/application/use-cases/products/update-product";
import { updateStockLevelsUseCase } from "@/application/use-cases/inventory/update-stock-levels";
import { idSchema } from "@/application/validation/id";
import { requirePermission } from "@/infrastructure/auth/guards";
import {
  auditRepository,
  categoryRepository,
  presentationRepository,
  productRepository,
} from "@/infrastructure/repositories";
import { imageStorage } from "@/infrastructure/storage";
import { runAction, runDataAction } from "./action-result";
import { revalidateCatalogViews } from "./revalidate";

// The admin panel (the admin role has every permission).
const requireAdmin = () => requirePermission("manage");

const auditDeps = { products: productRepository, audit: auditRepository };

export async function createProduct(input: unknown) {
  return runAction(async () => {
    const actor = await requireAdmin();
    const id = await createProductUseCase(
      {
        products: productRepository,
        categories: categoryRepository,
        presentations: presentationRepository,
      },
      input,
    );
    await recordProductCreatedUseCase(auditDeps, id, { actorId: actor.id });

    revalidateCatalogViews();
  });
}

// "Código no registrado → crear aquí", from the Almacén's phone: whoever
// receives or counts stock can register the pack in hand (name, category,
// price, photo). The admin completes the rest later from Productos.
export async function quickCreateProduct(input: unknown) {
  return runDataAction(async () => {
    const actor = await requirePermission("stock");
    const result = await quickCreateProductUseCase(
      {
        products: productRepository,
        categories: categoryRepository,
        presentations: presentationRepository,
      },
      input,
    );
    await recordProductCreatedUseCase(auditDeps, result.id, { actorId: actor.id });
    revalidateCatalogViews();
    return result;
  });
}

// The categories to choose from in that form.
export async function listQuickCategories() {
  return runDataAction(async () => {
    await requirePermission("stock");
    const categories = await listActiveCategoriesUseCase(categoryRepository);
    return categories.map((c) => ({
      id: c.id,
      name: c.name,
      parentId: c.parentId,
      icon: c.icon,
      isActive: c.isActive,
    }));
  });
}

export async function updateProduct(input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    await updateProductUseCase(
      {
        products: productRepository,
        categories: categoryRepository,
        presentations: presentationRepository,
        images: imageStorage,
      },
      input,
    );

    revalidateCatalogViews();
  });
}

// "Niveles de stock": minimum and critical level of many products at once.
export async function updateStockLevels(input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    await updateStockLevelsUseCase(
      { products: productRepository, categories: categoryRepository },
      input,
    );

    revalidateCatalogViews();
  });
}

// ids come from the client: validated before reaching the use case.
export async function deactivateProduct(id: number) {
  await requireAdmin();
  await setProductActiveUseCase(productRepository, idSchema.parse(id), false);

  revalidateCatalogViews();
}

export async function reactivateProduct(id: number) {
  await requireAdmin();
  await setProductActiveUseCase(productRepository, idSchema.parse(id), true);

  revalidateCatalogViews();
}

const presentationRepos = {
  presentations: presentationRepository,
  products: productRepository,
};

export async function createPresentation(input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    await createPresentationUseCase(presentationRepos, input);
    revalidatePath("/admin/products");
  });
}

export async function updatePresentation(id: number, input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    await updatePresentationUseCase(presentationRepos, idSchema.parse(id), input);
    revalidatePath("/admin/products");
  });
}

export async function setPresentationActive(id: number, isActive: boolean) {
  return runAction(async () => {
    await requireAdmin();
    await setPresentationActiveUseCase(
      presentationRepository,
      idSchema.parse(id),
      isActive,
    );
    revalidatePath("/admin/products");
  });
}
