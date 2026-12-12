import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { durationParts, formatDuration } from "./duration";

describe("formatDuration", () => {
  it("uses minutes only under an hour", () => {
    assert.equal(formatDuration(0), "0 minutos");
    assert.equal(formatDuration(1), "1 minuto");
    assert.equal(formatDuration(45), "45 minutos");
  });

  it("uses hours and minutes from an hour on", () => {
    assert.equal(formatDuration(60), "1 hora");
    assert.equal(formatDuration(61), "1 hora y 1 minuto");
    assert.equal(formatDuration(120), "2 horas");
    assert.equal(formatDuration(150), "2 horas y 30 minutos");
    assert.equal(formatDuration(160), "2 horas y 40 minutos");
    assert.equal(formatDuration(485), "8 horas y 5 minutos");
  });

  it("never shows negatives or decimals", () => {
    assert.deepEqual(durationParts(-5), { hours: 0, minutes: 0 });
    assert.equal(formatDuration(89.6), "1 hora y 30 minutos");
  });
});
