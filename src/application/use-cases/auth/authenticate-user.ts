import { compare } from "bcryptjs";
import type { AuthenticatedUser } from "@/domain/entities/user";
import type { UserRepository } from "@/domain/repositories/user-repository";
import { loginSchema } from "@/application/validation/user";

// A failed login still says who tried (when the username exists), so the
// audit log can show repeated attempts against one account.
export type AuthenticationResult =
  | { ok: true; user: AuthenticatedUser }
  | {
      ok: false;
      username: string | null;
      userId: number | null;
      // "inactive" only when the password was right: nobody else learns
      // that the account exists.
      reason: "invalid" | "inactive";
    };

export async function authenticateUserUseCase(
  repo: UserRepository,
  credentials: unknown,
): Promise<AuthenticationResult> {
  const parsed = loginSchema.safeParse(credentials);
  if (!parsed.success) return { ok: false, username: null, userId: null, reason: "invalid" };

  const { username } = parsed.data;
  const user = await repo.findByUsername(username);
  if (!user) return { ok: false, username, userId: null, reason: "invalid" };

  const passwordMatches = await compare(parsed.data.password, user.passwordHash);
  if (!passwordMatches) return { ok: false, username, userId: user.id, reason: "invalid" };
  if (!user.isActive) return { ok: false, username, userId: user.id, reason: "inactive" };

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
