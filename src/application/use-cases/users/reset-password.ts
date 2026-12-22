import { hash } from "bcryptjs";
import { ValidationError } from "@/domain/errors";
import type { UserRepository } from "@/domain/repositories/user-repository";

// The password an account gets back when the admin resets it (decision of
// the store, 2026-12-06): the person logs in with it and is told in person.
export const DEFAULT_PASSWORD = "password123";

export async function resetPasswordUseCase(repo: UserRepository, id: number) {
  const user = await repo.findById(id);
  if (!user) throw new ValidationError("El usuario no existe.");
  await repo.setPasswordHash(id, await hash(DEFAULT_PASSWORD, 10));
}
