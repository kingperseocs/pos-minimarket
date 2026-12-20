// Calling a Server Action from the browser can fail before it reaches the
// server (no internet, server down). That rejection is not a result: left
// alone it reaches React's error boundary and the whole screen is lost.
// Here it becomes an ordinary failed result the form shows, with what was
// filled still on screen.

export const OFFLINE_ERROR =
  "Sin conexión a internet: no se pudo completar. Vuelve a intentarlo cuando regrese la señal.";
export const UNEXPECTED_ERROR =
  "No se pudo completar por un problema del servidor. Inténtalo de nuevo.";

// redirect() and notFound() inside an action travel as errors: Next must
// still get them.
function isNavigation(error: unknown) {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR"));
}

export function isOfflineError(error: unknown) {
  return (typeof navigator !== "undefined" && navigator.onLine === false) || error instanceof TypeError;
}

export async function safeAction<T extends { ok: boolean }>(
  call: () => Promise<T>,
): Promise<T | { ok: false; error: string }> {
  try {
    return await call();
  } catch (error) {
    if (isNavigation(error)) throw error;
    console.error(error);
    return { ok: false, error: isOfflineError(error) ? OFFLINE_ERROR : UNEXPECTED_ERROR };
  }
}
