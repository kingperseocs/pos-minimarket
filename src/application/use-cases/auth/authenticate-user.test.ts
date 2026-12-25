import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashSync } from "bcryptjs";
import type { UserWithCredentials } from "@/domain/entities/user";
import type { UserRepository } from "@/domain/repositories/user-repository";
import { authenticateUserUseCase } from "./authenticate-user";

const passwordHash = hashSync("correcta", 4);
const users: UserWithCredentials[] = [
  { id: 1, name: "Ana", username: "ana", role: "admin", isActive: true, passwordHash },
  { id: 2, name: "Eva", username: "eva", role: "admin", isActive: false, passwordHash },
];
const repo = {
  findByUsername: async (username: string) => users.find((u) => u.username === username) ?? null,
} as unknown as UserRepository;
const login = (username: string, password: string) => authenticateUserUseCase(repo, { username, password });

describe("authenticateUserUseCase", () => {
  it("lets an active user in without exposing the hash", async () => {
    assert.deepEqual(await login("ana", "correcta"), {
      ok: true,
      user: { id: 1, name: "Ana", username: "ana", role: "admin" },
    });
  });

  it("says a user is inactive only when the password is right", async () => {
    assert.deepEqual(await login("eva", "correcta"), { ok: false, username: "eva", userId: 2, reason: "inactive" });
    assert.deepEqual(await login("eva", "mala"), { ok: false, username: "eva", userId: 2, reason: "invalid" });
  });

  it("refuses a wrong password, an unknown user and missing data", async () => {
    assert.equal((await login("ana", "mala")).ok, false);
    assert.deepEqual(await login("nadie", "x"), { ok: false, username: "nadie", userId: null, reason: "invalid" });
    assert.equal((await authenticateUserUseCase(repo, null)).ok, false);
  });
});
