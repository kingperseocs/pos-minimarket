import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CountCandidateRow } from "@/domain/entities/daily-count";
import type { DailyCountRepository } from "@/domain/repositories/daily-count-repository";
import { getDailyCountUseCase } from "./daily-count";

const row = (productId: number, productName: string, neverCounted: boolean): CountCandidateRow => ({
  candidate: {
    productId,
    balance: 10,
    lastCountedOn: neverCounted ? null : "2026-12-12",
    unitsOutLastWeek: 0,
    hasExpiring: false,
    recentlyReceived: false,
  },
  productName,
  categoryName: "Bebidas",
  tracksExpiry: false,
  lotDates: [],
});

describe("getDailyCountUseCase", () => {
  it("returns today's suggestions and the rest to add by hand, without repeats", async () => {
    const repo = {
      listCandidates: async () => [row(1, "Agua", true), row(2, "Zumo", false), row(3, "Café", false)],
    } as unknown as DailyCountRepository;
    const { suggested, others } = await getDailyCountUseCase(repo, 1, new Date("2026-12-13T15:00:00Z"));
    assert.ok(suggested.some((p) => p.productId === 1));
    const ids = [...suggested, ...others].map((p) => p.productId).sort();
    assert.deepEqual(ids, [1, 2, 3]);
    assert.ok(others.every((p) => p.reasons.length === 0));
    // Alphabetical, to find them easily.
    assert.deepEqual(
      others.map((p) => p.productName),
      [...others.map((p) => p.productName)].sort((a, b) => a.localeCompare(b, "es")),
    );
  });
});
