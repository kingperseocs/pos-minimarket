"use server";

import { revalidatePath } from "next/cache";
import {
  createLocationUseCase,
  setLocationActiveUseCase,
  updateLocationUseCase,
} from "@/application/use-cases/locations/manage-locations";
import { idSchema } from "@/application/validation/id";
import { requirePermission } from "@/infrastructure/auth/guards";
import { auditRepository, locationRepository } from "@/infrastructure/repositories";
import { imageStorage } from "@/infrastructure/storage";
import { runAction, runDataAction } from "./action-result";
import { revalidateCatalogViews } from "./revalidate";

const deps = { locations: locationRepository, audit: auditRepository, storage: imageStorage };

// Points of sale are the admin's; the Almacén only transfers to them.
const requireAdmin = async () => (await requirePermission("manage")).id;

function revalidateLocationViews() {
  revalidatePath("/admin/ubicaciones", "layout");
  revalidateCatalogViews();
}

export async function createLocation(input: unknown) {
  return runDataAction(async () => {
    const actorId = await requireAdmin();
    const result = await createLocationUseCase(deps, input, actorId);
    revalidateLocationViews();
    return result;
  });
}

export async function updateLocation(input: unknown) {
  return runAction(async () => {
    const actorId = await requireAdmin();
    await updateLocationUseCase(deps, input, actorId);
    revalidateLocationViews();
  });
}

export async function setLocationActive(id: number, isActive: boolean) {
  return runAction(async () => {
    const actorId = await requireAdmin();
    await setLocationActiveUseCase(deps, idSchema.parse(id), isActive, actorId);
    revalidateLocationViews();
  });
}
