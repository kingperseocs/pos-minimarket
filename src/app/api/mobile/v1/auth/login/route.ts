import { authenticateUserUseCase } from "@/application/use-cases/auth/authenticate-user";
import { can } from "@/domain/entities/user";
import { issueMobileToken } from "@/infrastructure/auth/mobile-session";
import { recordLogin, recordLoginFailed } from "@/infrastructure/auth/session-events";
import { userRepository } from "@/infrastructure/repositories";
import { mobileError, mobileJson, roleNotAvailable, safely } from "../../http";

// Same accounts and rules as the web login; answers with a token instead of
// a cookie.
export async function POST(request: Request) {
  let credentials: unknown;
  try {
    credentials = await request.json();
  } catch {
    return mobileError(400, "invalid_request", "Escribe tu usuario y tu contraseña.");
  }

  return safely(async () => {
    const result = await authenticateUserUseCase(userRepository, credentials);
    if (!result.ok) {
      await recordLoginFailed(result, "App móvil");
      return result.reason === "inactive"
        ? mobileError(403, "inactive_user", "Tu usuario está desactivado. Habla con el administrador.")
        : mobileError(401, "invalid_credentials", "Usuario o contraseña incorrectos.");
    }
    const { user } = result;
    if (!can(user.role, "stock")) return roleNotAvailable();

    const token = await issueMobileToken(user.id);
    await recordLogin(user, "App móvil");
    return mobileJson({ token, user });
  });
}
