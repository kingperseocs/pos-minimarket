import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { splitMessage } from "./telegram";

describe("splitMessage", () => {
  it("keeps a short message whole", () => {
    assert.deepEqual(splitMessage("hola\nmundo", 100), ["hola\nmundo"]);
  });

  it("splits on line breaks without exceeding the limit", () => {
    const parts = splitMessage(["aaaa", "bbbb", "cccc"].join("\n"), 9);
    assert.deepEqual(parts, ["aaaa\nbbbb", "cccc"]);
    assert.ok(parts.every((p) => p.length <= 9));
  });
});
