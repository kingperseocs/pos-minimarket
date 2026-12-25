import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { encode } from "next-auth/jwt";
import type { User } from "@/domain/entities/user";
import { issueMobileToken, resolveMobileSession } from "./mobile-session";

const SECRET = "test-secret-only-for-this-file";

const users: User[] = [
  { id: 1, name: "Ana", username: "ana", role: "warehouse", isActive: true },
  { id: 2, name: "Luis", username: "luis", role: "cashier", isActive: true },
  { id: 3, name: "Eva", username: "eva", role: "admin", isActive: false },
];
const repo = { findById: async (id: number) => users.find((u) => u.id === id) ?? null };
const resolve = (authorization: string | null) => resolveMobileSession(repo, authorization, "stock");

describe("mobile session", () => {
  before(() => {
    process.env.AUTH_SECRET = SECRET;
  });

  it("recognizes its own token, without the password hash", async () => {
    assert.deepEqual(await resolve(`Bearer ${await issueMobileToken(1)}`), {
      ok: true,
      user: { id: 1, name: "Ana", username: "ana", role: "warehouse" },
    });
  });

  it("refuses a missing, malformed or tampered token", async () => {
    const token = await issueMobileToken(1);
    const tampered = token.slice(0, -4) + (token.endsWith("AAAA") ? "BBBB" : "AAAA");
    for (const header of [null, "", token, "Bearer ", "Bearer abc", `Bearer ${tampered}`]) {
      assert.deepEqual(await resolve(header), { ok: false, reason: "unauthorized" });
    }
  });

  it("refuses an expired token", async () => {
    const token = await issueMobileToken(1, -60);
    assert.deepEqual(await resolve(`Bearer ${token}`), { ok: false, reason: "unauthorized" });
  });

  it("refuses a web session token", async () => {
    const web = await encode({ token: { id: 1 }, secret: SECRET, salt: "authjs.session-token" });
    assert.deepEqual(await resolve(`Bearer ${web}`), { ok: false, reason: "unauthorized" });
  });

  it("stops working when the user is deactivated or gone", async () => {
    for (const id of [3, 99]) {
      const token = await issueMobileToken(id);
      assert.deepEqual(await resolve(`Bearer ${token}`), { ok: false, reason: "unauthorized" });
    }
  });

  it("tells a role without access apart", async () => {
    const token = await issueMobileToken(2);
    assert.deepEqual(await resolve(`Bearer ${token}`), { ok: false, reason: "forbidden" });
  });
});
