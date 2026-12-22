import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { User } from "@/domain/entities/user";
import { filterUsers, isFilteringUsers, parseUserFilters } from "./user-filters";

const users: User[] = [
  { id: 1, name: "ADMINISTRADOR", username: "Admin2026", role: "admin", isActive: true },
  { id: 2, name: "CAJERO", username: "Cajero2026", role: "cashier", isActive: false },
];
const run = (params: Record<string, string>) => filterUsers(users, parseUserFilters(params)).map((u) => u.id);

describe("user filters", () => {
  it("searches name or login, role and status", () => {
    assert.deepEqual(run({ q: "cajero" }), [2]);
    assert.deepEqual(run({ rol: "admin" }), [1]);
    assert.deepEqual(run({ estado: "inactivos" }), [2]);
    assert.deepEqual(run({ rol: "nope" }), [1, 2]);
  });

  it("knows when something is filtered", () => {
    assert.equal(isFilteringUsers(parseUserFilters({})), false);
    assert.equal(isFilteringUsers(parseUserFilters({ rol: "cashier" })), true);
  });
});
