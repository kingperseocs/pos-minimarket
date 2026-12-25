import { decode, encode } from "next-auth/jwt";
import { can, type AuthenticatedUser, type Permission } from "@/domain/entities/user";
import type { UserRepository } from "@/domain/repositories/user-repository";

// The phone app's session: an encrypted token sent as "Authorization:
// Bearer". Its own salt derives another key from AUTH_SECRET, so a web cookie
// is not valid here nor this token on the web.
const SALT = "navexpress-mobile-session";
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is not set");
  return value;
}

export function issueMobileToken(userId: number, maxAge = MAX_AGE_SECONDS): Promise<string> {
  return encode({ token: { id: userId }, secret: secret(), salt: SALT, maxAge });
}

async function readUserId(authorization: string | null): Promise<number | null> {
  const token = /^Bearer (\S+)$/i.exec(authorization ?? "")?.[1];
  if (!token) return null;
  const key = secret();
  try {
    const id = (await decode({ token, secret: key, salt: SALT }))?.id;
    return typeof id === "number" && Number.isInteger(id) ? id : null;
  } catch {
    // Expired, tampered with, or not ours.
    return null;
  }
}

export type MobileSession =
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; reason: "unauthorized" | "forbidden" };

// The token only says who it is. Whether they are still active and their
// role are read on every request, so deactivating someone works at once.
export async function resolveMobileSession(
  users: Pick<UserRepository, "findById">,
  authorization: string | null,
  permission: Permission,
): Promise<MobileSession> {
  const id = await readUserId(authorization);
  const user = id === null ? null : await users.findById(id);
  if (!user?.isActive) return { ok: false, reason: "unauthorized" };
  if (!can(user.role, permission)) return { ok: false, reason: "forbidden" };
  return {
    ok: true,
    user: { id: user.id, name: user.name, username: user.username, role: user.role },
  };
}
