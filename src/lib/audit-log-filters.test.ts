import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { auditLogQuery, hasAuditLogFilters, parseAuditLogFilters } from "./audit-log-filters";

const today = "2026-12-07";

describe("parseAuditLogFilters", () => {
  it("defaults to the first page of 10 and no filters", () => {
    const filters = parseAuditLogFilters({}, today);
    assert.equal(filters.page, 1);
    assert.equal(filters.pageSize, 10);
    assert.equal(filters.to, today);
    assert.equal(hasAuditLogFilters(filters), false);
  });

  it("reads search, module, action, page and size", () => {
    const filters = parseAuditLogFilters(
      { q: "  4567 ", modulo: "sesion", accion: "user_login", pagina: "3", por: "25" },
      today,
    );
    assert.deepEqual(
      { q: filters.search, m: filters.module, a: filters.action, p: filters.page, s: filters.pageSize },
      { q: "4567", m: "sesion", a: "user_login", p: 3, s: 25 },
    );
    assert.equal(hasAuditLogFilters(filters), true);
  });

  it("drops unknown values and an action outside the module", () => {
    const filters = parseAuditLogFilters(
      { modulo: "nada", accion: "drop_table", pagina: "-2", por: "7" },
      today,
    );
    assert.equal(filters.module, undefined);
    assert.equal(filters.action, undefined);
    assert.equal(filters.page, 1);
    assert.equal(filters.pageSize, 10);
    assert.equal(parseAuditLogFilters({ modulo: "caja", accion: "user_login" }, today).action, undefined);
  });
});

describe("auditLogQuery", () => {
  it("turns a module into its types and the text into matching types", () => {
    const query = auditLogQuery(parseAuditLogFilters({ modulo: "sesion", q: "cerró" }, today));
    assert.deepEqual(query.types?.sort(), ["user_login", "user_login_failed", "user_logout"]);
    assert.deepEqual(query.searchTypes, ["user_logout"]);
  });
});
