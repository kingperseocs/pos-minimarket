import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compare } from "bcryptjs";
import { ZodError } from "zod";
import type { UserWithCredentials } from "@/domain/entities/user";
import { ValidationError } from "@/domain/errors";
import type { UserRepository } from "@/domain/repositories/user-repository";
import { DEFAULT_PASSWORD, resetPasswordUseCase } from "./reset-password";
import { updateUserUseCase } from "./update-user";

function memoryRepo() {
  const users: UserWithCredentials[] = [
    { id: 1, name: "ADMINISTRADOR", username: "Admin2026", role: "admin", isActive: true, passwordHash: "x" },
    { id: 2, name: "CAJERO", username: "Cajero2026", role: "cashier", isActive: true, passwordHash: "y" },
  ];
  const repo = {
    async findById(id: number) {
      return users.find((u) => u.id === id) ?? null;
    },
    async findByUsername(username: string) {
      return users.find((u) => u.username === username) ?? null;
    },
    async update(id: number, data: { name: string; username: string }) {
      Object.assign(users.find((u) => u.id === id)!, data);
    },
    async setPasswordHash(id: number, passwordHash: string) {
      users.find((u) => u.id === id)!.passwordHash = passwordHash;
    },
  } as unknown as UserRepository;
  return { repo, users };
}

describe("updateUserUseCase", () => {
  it("changes the name and the login", async () => {
    const { repo, users } = memoryRepo();
    await updateUserUseCase(repo, 2, { name: " Ana Torres ", username: "ana2026" });
    assert.equal(users[1].name, "Ana Torres");
    assert.equal(users[1].username, "ana2026");
  });

  it("keeps the same login without calling it a duplicate", async () => {
    const { repo, users } = memoryRepo();
    await updateUserUseCase(repo, 2, { name: "Caja 1", username: "Cajero2026" });
    assert.equal(users[1].name, "Caja 1");
  });

  it("refuses a login another account has", async () => {
    const { repo } = memoryRepo();
    await assert.rejects(updateUserUseCase(repo, 2, { name: "X", username: "Admin2026" }), ValidationError);
  });

  it("refuses short logins or logins with spaces", async () => {
    const { repo } = memoryRepo();
    await assert.rejects(updateUserUseCase(repo, 2, { name: "X", username: "ab" }), ZodError);
    await assert.rejects(updateUserUseCase(repo, 2, { name: "X", username: "ana torres" }), ZodError);
  });
});

describe("resetPasswordUseCase", () => {
  it("leaves password123 as the password", async () => {
    const { repo, users } = memoryRepo();
    await resetPasswordUseCase(repo, 2);
    assert.equal(await compare(DEFAULT_PASSWORD, users[1].passwordHash), true);
    assert.equal(DEFAULT_PASSWORD, "password123");
  });

  it("fails for an unknown account", async () => {
    const { repo } = memoryRepo();
    await assert.rejects(resetPasswordUseCase(repo, 99), ValidationError);
  });
});
