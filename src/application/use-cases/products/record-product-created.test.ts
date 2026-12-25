import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AuditEventInput } from "@/domain/entities/audit";
import type { Product } from "@/domain/entities/product";
import { auditEventDescription } from "@/lib/audit-log";
import { recordProductCreatedUseCase } from "./record-product-created";

const products = {
  findById: async () =>
    ({
      name: "Chocolate Sublime",
      priceSale: 2.5,
      priceCost: null,
      categoryName: "Chocolates",
      barcode: "7750885004138",
    }) as Product,
};
const now = new Date("2026-12-25T15:00:00Z");

describe("recordProductCreatedUseCase", () => {
  it("records who created it, from where and at what price", async () => {
    const events: AuditEventInput[] = [];
    const audit = { record: async (event: AuditEventInput) => void events.push(event) };
    await recordProductCreatedUseCase(
      { products, audit },
      8,
      { actorId: 4, client: "App móvil" },
      now,
    );
    assert.deepEqual(events, [
      {
        type: "product_created",
        actorId: 4,
        payload: {
          productId: 8,
          name: "Chocolate Sublime",
          priceSale: 2.5,
          categoryName: "Chocolates",
          barcode: "7750885004138",
          client: "App móvil",
        },
        occurredAt: now,
      },
    ]);
    const { type, payload } = events[0];
    assert.match(
      auditEventDescription({ type, payload: payload! }),
      /^Chocolate Sublime · S\/\s?2\.50 · Chocolates$/,
    );
  });

  it("never makes the creation fail", async () => {
    const audit = { record: async () => Promise.reject(new Error("down")) };
    await recordProductCreatedUseCase({ products, audit }, 8, { actorId: 4 }, now);
  });
});
