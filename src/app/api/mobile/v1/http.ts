import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { AuthenticatedUser, Permission } from "@/domain/entities/user";
import { InvalidImageError, ValidationError } from "@/domain/errors";
import { resolveMobileSession } from "@/infrastructure/auth/mobile-session";
import { userRepository } from "@/infrastructure/repositories";

// What the phone app reacts to; `error` is the text it shows.
export type MobileErrorCode =
  | "invalid_request"
  | "invalid_credentials"
  | "inactive_user"
  | "role_not_available"
  | "unauthorized"
  | "server";

// Sessions and stock are never kept by a cache on the way.
const HEADERS = { "Cache-Control": "no-store" };

export function mobileJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: HEADERS });
}

export function mobileError(status: number, code: MobileErrorCode, error: string) {
  return mobileJson({ code, error }, status);
}

// Data the POS refuses, with a reason the phone can show. Anything else is
// rethrown: it is a failure of the POS and may work later.
export function mobileRejection(error: unknown) {
  if (error instanceof ZodError) {
    return mobileError(422, "invalid_request", error.issues[0]?.message ?? "Datos inválidos");
  }
  if (error instanceof ValidationError || error instanceof InvalidImageError) {
    return mobileError(422, "invalid_request", error.message);
  }
  throw error;
}

export function roleNotAvailable() {
  return mobileError(
    403,
    "role_not_available",
    "Tu módulo aún no está disponible en la app. Por ahora usa el POS web.",
  );
}

// Runs a handler for the signed-in user. The app is for whoever moves stock
// (admin and warehouse keeper).
export async function withMobileUser(
  request: Request,
  handler: (user: AuthenticatedUser) => Promise<Response>,
  permission: Permission = "stock",
): Promise<Response> {
  return safely(async () => {
    const session = await resolveMobileSession(
      userRepository,
      request.headers.get("authorization"),
      permission,
    );
    if (session.ok) return handler(session.user);
    if (session.reason === "forbidden") return roleNotAvailable();
    return mobileError(401, "unauthorized", "Tu sesión terminó. Vuelve a ingresar.");
  });
}

// The app always gets JSON it can show, never Next's error page.
export async function safely(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    console.error("Mobile request failed", error);
    return mobileError(500, "server", "El POS tuvo un problema. Inténtalo de nuevo.");
  }
}
