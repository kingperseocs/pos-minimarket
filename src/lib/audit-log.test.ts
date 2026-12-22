import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  auditEventChanges,
  auditEventDescription,
  auditEventModule,
  auditEventTypesMatching,
  auditEventTypesOf,
  auditValue,
} from "./audit-log";

describe("audit log modules", () => {
  it("groups session events and finds types by their label", () => {
    assert.equal(auditEventModule("user_login"), "sesion");
    assert.deepEqual(auditEventTypesOf("sesion").sort(), ["user_login", "user_login_failed", "user_logout"]);
    assert.ok(auditEventTypesMatching("sesion").includes("user_logout"));
    assert.deepEqual(auditEventTypesMatching("  "), []);
  });
});

describe("auditEventChanges", () => {
  it("lists only the fields an edit changed, in plain language", () => {
    const changes = auditEventChanges("worker_updated", {
      from: { company: "LATAM", birthDate: "1990-10-02", dni: "12345678", badgePhotoKey: null },
      to: { company: "Talma", birthDate: "1990-10-02", dni: "12345678", badgePhotoKey: "workers/a.webp" },
    });
    assert.deepEqual(changes, [
      { field: "Empresa", before: "LATAM", after: "Talma" },
      { field: "Foto del fotocheck", before: "—", after: "Agregada" },
    ]);
  });

  it("formats a discount policy change, money included", () => {
    const changes = auditEventChanges("policy_changed", {
      policyId: 4,
      from: { maxDiscountedUnitsPerDay: 3, pointsPerSol: 1, birthdayGiftMaxAmount: 10 },
      to: { maxDiscountedUnitsPerDay: 3, pointsPerSol: 2, birthdayGiftMaxAmount: 15 },
    });
    assert.equal(changes.length, 2);
    assert.deepEqual(changes[0], { field: "Puntos por cada S/ 1", before: "1", after: "2" });
    assert.equal(changes[1].field, "Tope del regalo de cumpleaños");
    assert.match(changes[1].after, /15\.00/);
  });

  it("shows the monthly goal before and after", () => {
    const changes = auditEventChanges("goal_changed", {
      month: "2026-12",
      from: { month: "2026-11", amount: 20000 },
      to: 25000,
      goalId: 9,
    });
    assert.equal(changes[0].field, "Mes");
    assert.equal(changes[1].field, "Meta del mes");
    assert.match(changes[1].before, /20,000\.00|20 000,00|20000/);
  });

  it("uses the status labels for approvals and suspensions", () => {
    assert.deepEqual(auditEventChanges("worker_suspended", { from: "active", to: "suspended" }), [
      { field: "Estado", before: "Activo", after: "Suspendido" },
    ]);
  });

  it("lists a login's data without ids", () => {
    assert.deepEqual(auditEventChanges("user_login", { username: "caja1", role: "cashier" }), [
      { field: "Usuario", before: "—", after: "caja1" },
      { field: "Rol", before: "—", after: "Cajero" },
    ]);
  });

  it("tolerates an unknown payload", () => {
    const changes = auditEventChanges("stock_adjusted", {
      productId: 3,
      items: [{ a: 1 }],
      weird: { nested: true },
      list: [1, 2],
    });
    assert.deepEqual(changes, [
      { field: "weird", before: "—", after: "nested: Sí" },
      { field: "list", before: "—", after: "1, 2" },
    ]);
  });
});

describe("auditValue", () => {
  it("formats dates, booleans and empties", () => {
    assert.equal(auditValue("workDate", "2026-12-07"), "07/12/2026");
    assert.equal(auditValue("offline", true), "Sí");
    assert.equal(auditValue("note", ""), "—");
    assert.match(auditValue("deviceAt", "2026-12-07T15:30:00.000Z"), /07\/12\/2026/);
  });
});

describe("auditEventDescription", () => {
  it("describes logins and worker events", () => {
    assert.equal(
      auditEventDescription({ type: "user_login", payload: { username: "ana", role: "admin" }, actorName: "Ana" }),
      "Inicio de sesión — Ana (Administrador)",
    );
    assert.match(
      auditEventDescription({ type: "user_login_failed", payload: { username: "ana" } }),
      /«ana»/,
    );
    assert.equal(
      auditEventDescription({
        type: "worker_suspended",
        payload: { from: "active", to: "suspended" },
        workerName: "Luis Pérez",
      }),
      "Luis Pérez — Activo → Suspendido",
    );
  });
});
