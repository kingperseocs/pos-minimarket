import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSalesFilters } from "./sales-filters";

const today = "2026-12-06";

describe("sales filters", () => {
  it("reads the day, status and type", () => {
    assert.deepEqual(parseSalesFilters({ date: "2026-12-01", estado: "issued", tipo: "boleta" }, today), {
      date: "2026-12-01",
      status: "issued",
      docType: "boleta",
    });
  });

  it("falls back to today for a missing, bad or future date", () => {
    assert.equal(parseSalesFilters({}, today).date, today);
    assert.equal(parseSalesFilters({ date: "06/12/2026" }, today).date, today);
    assert.equal(parseSalesFilters({ date: "2027-01-01" }, today).date, today);
  });

  it("ignores unknown statuses and types", () => {
    const filters = parseSalesFilters({ estado: "otro", tipo: "ticket" }, today);
    assert.equal(filters.status, undefined);
    assert.equal(filters.docType, undefined);
  });
});
