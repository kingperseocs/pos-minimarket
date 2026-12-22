import type { NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authenticateUserUseCase } from "@/application/use-cases/auth/authenticate-user";
import type { AuditEventInput } from "@/domain/entities/audit";
import { auditRepository, userRepository } from "@/infrastructure/repositories";

// Logins and logouts go to the audit log; a failure to write it never
// blocks the session itself.
async function recordSessionEvent(event: Omit<AuditEventInput, "occurredAt">) {
  try {
    await auditRepository.record({ ...event, occurredAt: new Date() });
  } catch (error) {
    console.error("No se pudo registrar el evento de sesión", error);
  }
}

// No database adapter: sessions are JWTs and login is by credentials, so
// Auth.js never reads the users/accounts/sessions tables itself (and its
// adapter only accepts string ids, while users.id_user is numeric).
export const authConfig: NextAuthConfig = {
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        username: {},
        password: {},
      },
      // Auth.js models user ids as strings; ours is numeric again in the JWT.
      authorize: async (credentials) => {
        const result = await authenticateUserUseCase(userRepository, credentials);
        if (!result.ok) {
          // Never the password: only the username that was tried.
          await recordSessionEvent({
            type: "user_login_failed",
            actorId: result.userId,
            payload: result.username ? { username: result.username } : {},
          });
          return null;
        }
        const { user } = result;
        await recordSessionEvent({
          type: "user_login",
          actorId: user.id,
          payload: { username: user.username, role: user.role },
        });
        return { ...user, id: String(user.id) };
      },
    }),
  ],
  events: {
    signOut: async (message) => {
      const id = "token" in message ? Number(message.token?.id) : NaN;
      if (Number.isInteger(id)) {
        await recordSessionEvent({ type: "user_logout", actorId: id });
      }
    },
  },
  callbacks: {
    jwt: async ({ token, user }) => {
      if (user) {
        token.id = Number(user.id);
        token.role = user.role;
      }
      // Tokens issued before migration 0008 carry a uuid: sign them out so
      // the next login gets the numeric id.
      if (!Number.isInteger(token.id)) return null;
      return token;
    },
    session: async ({ session, token }) => ({
      ...session,
      user: { ...session.user, id: token.id, role: token.role },
    }),
  },
};
