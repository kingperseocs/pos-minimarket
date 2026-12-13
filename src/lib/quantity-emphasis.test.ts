import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emphasisParts, quantityKeywords } from "./quantity-emphasis";

const strong = (text: string, packs: string[] = []) =>
  emphasisParts(text, quantityKeywords(packs))
    .filter((p) => p.strong)
    .map((p) => p.text);

describe("emphasisParts", () => {
  it("stresses amounts and packaging words, not the connectors", () => {
    assert.deepEqual(
      strong("Llegaron 72 unidades: 2 Cajas. Cada Caja trae 18 Paquetes de 2 unidades.", [
        "Caja 18×2",
        "Paquete",
      ]),
      ["72 unidades", "2 Cajas", "Caja", "18 Paquetes", "2 unidades"],
    );
  });

  it("stresses the abbreviated units", () => {
    assert.deepEqual(strong("Llevas 1 Caja a Corpac-Hco, es decir 24 unds.", ["Caja x24"]), [
      "1 Caja",
      "24 unds",
    ]);
  });

  it("keeps the text whole", () => {
    const text = "En Almacén-Home hay 182 unidades; después quedarán 176.";
    const parts = emphasisParts(text, quantityKeywords());
    assert.equal(parts.map((p) => p.text).join(""), text);
    assert.deepEqual(
      parts.filter((p) => p.strong).map((p) => p.text),
      ["182 unidades", "176"],
    );
  });

  it("doesn't stress words that only contain a keyword", () => {
    assert.deepEqual(strong("Las cajeras y la unidad", ["Caja"]), ["unidad"]);
    assert.deepEqual(strong("Almacén-Home"), []);
  });
});
