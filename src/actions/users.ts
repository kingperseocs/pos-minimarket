"use server";

import { revalidatePath } from "next/cache";
import { createUserUseCase } from "@/application/use-cases/users/create-user";
import { resetPasswordUseCase } from "@/application/use-cases/users/reset-password";
import { updateUserUseCase } from "@/application/use-cases/users/update-user";
import { setUserActiveUseCase } from "@/application/use-cases/users/set-user-active";
import { idSchema } from "@/application/validation/id";
import { requirePermission } from "@/infrastructure/auth/guards";
import { userRepository } from "@/infrastructure/repositories";
import { runAction } from "./action-result";

// The admin panel (the admin role has every permission).
const requireAdmin = () => requirePermission("manage");

export async function createUser(input: unknown) {
  await requireAdmin();
  await createUserUseCase(userRepository, input);

  revalidatePath("/admin/users");
}

export async function setUserActive(id: number, isActive: boolean) {
  await requireAdmin();
  await setUserActiveUseCase(userRepository, idSchema.parse(id), isActive);

  revalidatePath("/admin/users");
}

// Name and login of an account ("Ese usuario ya está en uso" comes back as
// the error to show).
export async function updateUser(id: number, input: unknown) {
  return runAction(async () => {
    await requireAdmin();
    await updateUserUseCase(userRepository, idSchema.parse(id), input);
    revalidatePath("/admin/users");
  });
}

// Back to the default password (password123).
export async function resetUserPassword(id: number) {
  return runAction(async () => {
    await requireAdmin();
    await resetPasswordUseCase(userRepository, idSchema.parse(id));
  });
}
