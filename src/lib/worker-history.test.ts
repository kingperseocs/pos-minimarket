import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { workerEventDetail } from "./worker-history";

describe("workerEventDetail", () => {
  it("lists every field the admin edited, without photo keys", () => {
    const detail = workerEventDetail("worker_updated", {
      from: { company: "LATAM", birthDate: "1990-10-02", badgePhotoKey: null },
      to: {
        company: "Talma",
        birthDate: "1990-02-10",
        badgePhotoKey: "workers/0b6f7a52-3c2e-4b0a-9f4e-1d2c3b4a5f60.webp",
      },
    });
    assert.equal(
      detail,
      "Empresa: LATAM → Talma · Fecha de nacimiento: 02/10/1990 → 10/02/1990 · Foto del fotocheck: agregada",
    );
    assert.doesNotMatch(detail, /workers\//);
  });

  it("says a replaced photo was changed", () => {
    assert.equal(
      workerEventDetail("worker_updated", { from: { badgePhotoKey: "a" }, to: { badgePhotoKey: "b" } }),
      "Foto del fotocheck: cambiada",
    );
  });

  it("shows status changes with their labels", () => {
    assert.equal(
      workerEventDetail("worker_suspended", { from: "active", to: "suspended" }),
      "Activo → Suspendido",
    );
  });

  it("tells where the name of a registration came from", () => {
    assert.equal(
      workerEventDetail("worker_registered", { nameSource: "api", company: "LAP" }),
      "Nombre de RENIEC · Empresa: LAP",
    );
    assert.equal(workerEventDetail("worker_registered", { nameSource: "manual" }), "Nombre escrito a mano");
  });

  it("names the channel and tolerates odd payloads", () => {
    assert.equal(workerEventDetail("worker_pin_failed", { channel: "mis-puntos" }), "(en «Mis puntos»)");
    assert.equal(workerEventDetail("worker_updated", { from: "x", to: null }), "");
  });
});
