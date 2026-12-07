import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Supplier } from "@/domain/entities/supplier";
import { filterSuppliers, isFiltering, parseSupplierFilters } from "./supplier-filters";

function supplier(over: Partial<Supplier>): Supplier {
  return {
    id: 1, ruc: null, businessName: "X", tradeName: null, contactName: null, phone: null,
    email: null, address: null, website: null, claimsContactName: null, claimsPhone: null,
    catalogUrl: null, notes: null, isActive: true, categories: [],
    orderDays: [], orderTimeFrom: null, orderTimeTo: null, deliveryDays: [],
    deliveryTimeFrom: null, deliveryTimeTo: null, driverName: null, driverPhone: null,
    banks: null, acceptsYapePlin: false, yapePlinPhone: null, givesCredit: false, creditDays: null,
    ...over,
  };
}

const aje = supplier({ id: 5, businessName: "AJEPER S.A.", tradeName: "AJE", contactName: "Luis Zevallos", phone: "962 208 505", categories: [{ id: 2, name: "Lácteos" }] });
const gloria = supplier({ id: 6, businessName: "GLORIA S.A.", contactName: "José Ñique", phone: "987654321", isActive: false });
const categories = [{ id: 1, parentId: null }, { id: 2, parentId: 1 }];

const run = (params: Record<string, string>) =>
  filterSuppliers([aje, gloria], categories, parseSupplierFilters(params)).map((s) => s.id);

describe("supplier filters", () => {
  it("finds the salesperson by name, ignoring accents and case", () => {
    assert.deepEqual(run({ vendedor: "luis" }), [5]);
    assert.deepEqual(run({ vendedor: "jose nique" }), [6]);
  });

  it("finds the salesperson's phone with or without spaces", () => {
    assert.deepEqual(run({ vendedor: "962208505" }), [5]);
    assert.deepEqual(run({ vendedor: "962 208" }), [5]);
    assert.deepEqual(run({ vendedor: "2208" }), [5]);
  });

  it("combines with category and status", () => {
    assert.deepEqual(run({ vendedor: "9", estado: "activos" }), [5]);
    assert.deepEqual(run({ vendedor: "9", estado: "inactivos" }), [6]);
    assert.deepEqual(run({ categoria: "2", vendedor: "jose" }), []);
  });

  it("knows when something is filtered", () => {
    assert.equal(isFiltering(parseSupplierFilters({})), false);
    assert.equal(isFiltering(parseSupplierFilters({ vendedor: "luis" })), true);
  });
});
