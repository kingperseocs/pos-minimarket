import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { displayLocationName } from "./location-display";

describe("displayLocationName", () => {
  it("shows the store's own names for the two fixed places", () => {
    assert.equal(displayLocationName("Almacén"), "Almacén-Home");
    assert.equal(displayLocationName(" almacen "), "Almacén-Home");
    assert.equal(displayLocationName("Tienda"), "Corpac-Hco");
    assert.equal(displayLocationName("TIENDA"), "Corpac-Hco");
  });

  it("leaves any other name as it is", () => {
    assert.equal(displayLocationName("Máquina Piso 2"), "Máquina Piso 2");
  });
});
