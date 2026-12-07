import { userUpdateSchema } from "@/application/validation/user";
import { ValidationError } from "@/domain/errors";
import type { UserRepository } from "@/domain/repositories/user-repository";

// Name and login of an account. The login must stay unique.
export async function updateUserUseCase(repo: UserRepository, id: number, input: unknown) {
  const data = userUpdateSchema.parse(input);
  const current = await repo.findById(id);
  if (!current) throw new ValidationError("El usuario no existe.");
  const owner = await repo.findByUsername(data.username);
  if (owner && owner.id !== id) throw new ValidationError("Ese usuario ya está en uso.");
  await repo.update(id, data);
}
