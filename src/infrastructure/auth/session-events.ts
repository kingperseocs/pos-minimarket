import type { AuditEventInput } from "@/domain/entities/audit";
import type { AuthenticatedUser } from "@/domain/entities/user";
import { auditRepository } from "@/infrastructure/repositories";

// Logins and logouts, from the web and from the phone app, go to the audit
// log; a failure to write it never blocks the session itself.
async function recordSessionEvent(event: Omit<AuditEventInput, "occurredAt">) {
  try {
    await auditRepository.record({ ...event, occurredAt: new Date() });
  } catch (error) {
    console.error("No se pudo registrar el evento de sesión", error);
  }
}

// Shown in the audit log as "Desde". The web records none.
export type SessionClient = "App móvil";

const from = (client?: SessionClient) => (client ? { client } : {});

export function recordLogin(user: AuthenticatedUser, client?: SessionClient) {
  return recordSessionEvent({
    type: "user_login",
    actorId: user.id,
    payload: { username: user.username, role: user.role, ...from(client) },
  });
}

// Never the password: only the username that was tried.
export function recordLoginFailed(
  attempt: { username: string | null; userId: number | null },
  client?: SessionClient,
) {
  return recordSessionEvent({
    type: "user_login_failed",
    actorId: attempt.userId,
    payload: { ...(attempt.username ? { username: attempt.username } : {}), ...from(client) },
  });
}

export function recordLogout(userId: number, client?: SessionClient) {
  return recordSessionEvent({ type: "user_logout", actorId: userId, payload: from(client) });
}
