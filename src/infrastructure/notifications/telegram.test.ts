import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { splitMessage, threadFor } from "./telegram";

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

describe("threadFor", () => {
  it("sends each kind to its topic, or the general chat when it is missing", () => {
    const ids = { alerts: 4, receptions: 6 };
    assert.equal(threadFor(ids, "alerts"), 4);
    assert.equal(threadFor(ids, "transfers"), undefined);
    assert.equal(threadFor(ids), undefined);
  });
});
