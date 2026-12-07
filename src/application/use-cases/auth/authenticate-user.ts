import { compare } from "bcryptjs";
import type { AuthenticatedUser } from "@/domain/entities/user";
import type { UserRepository } from "@/domain/repositories/user-repository";
import { loginSchema } from "@/application/validation/user";

// A failed login still says who tried (when the username exists), so the
// audit log can show repeated attempts against one account.
export type AuthenticationResult =
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; username: string | null; userId: number | null };

export async function authenticateUserUseCase(
  repo: UserRepository,
  credentials: unknown,
): Promise<AuthenticationResult> {
  const parsed = loginSchema.safeParse(credentials);
  if (!parsed.success) return { ok: false, username: null, userId: null };

  const { username } = parsed.data;
  const user = await repo.findByUsername(username);
  if (!user) return { ok: false, username, userId: null };

  const passwordMatches = await compare(parsed.data.password, user.passwordHash);
  if (!user.isActive || !passwordMatches) return { ok: false, username, userId: user.id };

  return {
    ok: true,
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
    },
  };
}
