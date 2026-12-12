import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  packBaseName,
  packComposition,
  packCount,
  pluralPack,
  transferSentences,
  unitsInPacks,
  unitsLabel,
} from "./packaging-description";

const paquete = { id: 1, name: "Paquete x2", unitsTotal: 2, parentId: null, qtyOfParent: 2 };
const caja = { id: 2, name: "Caja 18×2", unitsTotal: 36, parentId: 1, qtyOfParent: 18 };

describe("packaging description", () => {
  it("reads the base name and the Spanish plural", () => {
    assert.equal(packBaseName("Caja 18×2"), "Caja");
    assert.equal(packBaseName("Paquete x6"), "Paquete");
    assert.equal(packBaseName("Caja"), "Caja");
    assert.equal(pluralPack("Caja", 2), "Cajas");
    assert.equal(pluralPack("Paquete", 18), "Paquetes");
    assert.equal(pluralPack("Cajón", 3), "Cajones");
    assert.equal(pluralPack("Display", 6), "Displays");
    assert.equal(pluralPack("Caja", 1), "Caja");
    assert.equal(unitsLabel(1), "1 unidad");
    assert.equal(packCount(2, caja), "2 Cajas");
    assert.equal(packCount(12, null), "12 unidades");
  });

  it("describes a two-level chain", () => {
    assert.equal(packComposition(caja, [paquete, caja]), "Cada Caja trae 18 Paquetes de 2 unidades");
    assert.equal(packComposition(paquete, [paquete, caja]), "Cada Paquete trae 2 unidades");
  });

  it("describes three levels", () => {
    const packs = [
      { id: 1, name: "Paquete x6", unitsTotal: 6, parentId: null, qtyOfParent: 6 },
      { id: 2, name: "Display 4×6", unitsTotal: 24, parentId: 1, qtyOfParent: 4 },
      { id: 3, name: "Caja 6×4×6", unitsTotal: 144, parentId: 2, qtyOfParent: 6 },
    ];
    assert.equal(
      packComposition(packs[2], packs),
      "Cada Caja trae 6 Displays · cada Display trae 4 Paquetes de 6 unidades",
    );
  });

  it("reads the format from a single-level name when it adds up", () => {
    const single = { id: 5, name: "Caja 18×2", unitsTotal: 36, parentId: null, qtyOfParent: 36 };
    assert.equal(packComposition(single, [single]), "Cada Caja trae 18 Paquetes de 2 unidades");
    const wrong = { ...single, unitsTotal: 40, qtyOfParent: 40 };
    assert.equal(packComposition(wrong, [wrong]), "Cada Caja trae 40 unidades");
  });

  it("falls back to the total without nesting data, and says nothing for units", () => {
    assert.equal(packComposition({ id: 9, name: "Fardo", unitsTotal: 12 }, []), "Cada Fardo trae 12 unidades");
    assert.equal(packComposition(null, []), null);
  });

  it("stops at a missing parent", () => {
    const orphan = { id: 7, name: "Caja", unitsTotal: 36, parentId: 99, qtyOfParent: 18 };
    assert.equal(packComposition(orphan, [orphan]), "Cada Caja trae 36 unidades");
  });
});

describe("transferSentences", () => {
  const packs = [paquete, caja];

  it("tells the transfer in full sentences, the store short of stock included", () => {
    const text = transferSentences({ quantity: 3, pack: paquete, packs, sayIn: paquete, available: 182, inStore: -5 });
    assert.equal(text.carry, "Llevas 3 Paquetes a Corpac-Hco, o sea 6 unidades. Cada Paquete trae 2 unidades.");
    assert.equal(text.warehouse, "En Almacén-Home hay 182 unidades; después del traslado quedarán 176 unidades (88 Paquetes).");
    assert.equal(
      text.store,
      "Corpac-Hco figura con 5 unidades de menos porque se vendieron sin stock registrado; con este traslado quedará con 1 unidad.",
    );
    assert.equal(text.tooMany, false);
  });

  it("says when there isn't enough in the Almacén", () => {
    const text = transferSentences({ quantity: 6, pack: caja, packs, sayIn: caja, available: 182, inStore: 3 });
    assert.equal(text.tooMany, true);
    assert.equal(
      text.warehouse,
      "En Almacén-Home solo hay 182 unidades (5 Cajas y 2 unidades sueltas): no alcanza para llevar 216 unidades.",
    );
    assert.equal(text.store, "En Corpac-Hco hay 3 unidades.");
  });

  it("handles loose units and an empty store", () => {
    const text = transferSentences({ quantity: 4, pack: null, packs, sayIn: null, available: 10, inStore: 0 });
    assert.equal(text.carry, "Llevas 4 unidades a Corpac-Hco.");
    assert.equal(text.store, "Corpac-Hco no tiene unidades de este producto; con este traslado tendrá 4 unidades.");
    assert.equal(unitsInPacks(1, paquete), null);
  });

  it("names the point of sale it goes to", () => {
    const text = transferSentences({
      quantity: 2,
      pack: caja,
      packs,
      sayIn: caja,
      available: 182,
      inStore: 12,
      destination: "Máquina Senati",
    });
    assert.match(text.carry, /^Llevas 2 Cajas a Máquina Senati, o sea 72 unidades\./);
    assert.equal(text.store, "En Máquina Senati hay 12 unidades; con este traslado tendrá 84 unidades.");
  });
});
