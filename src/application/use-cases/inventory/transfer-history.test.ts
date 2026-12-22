import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { StockTransfer } from "@/domain/entities/receiving";
import type { ReceivingRepository } from "@/domain/repositories/receiving-repository";
import { listTransferHistoryUseCase, TRANSFER_HISTORY_PAGE_SIZE } from "./transfer-stock";

// A repository holding `total` transfers (ids total..1, newest first) that
// records the pages it was asked for.
function repoWith(total: number) {
  const all = Array.from({ length: total }, (_, i) => ({ id: total - i }) as StockTransfer);
  const asked: [number, number][] = [];
  const repo = {
    pageTransfers: async (offset: number, limit: number) => {
      asked.push([offset, limit]);
      return { transfers: all.slice(offset, offset + limit), total };
    },
  } as unknown as ReceivingRepository;
  return { repo, asked };
}

describe("listTransferHistoryUseCase", () => {
  it("returns the requested page and how many pages there are", async () => {
    const { repo, asked } = repoWith(25);
    const result = await listTransferHistoryUseCase(repo, 2);
    assert.equal(result.page, 2);
    assert.equal(result.pageCount, 3);
    assert.equal(result.total, 25);
    assert.deepEqual(asked, [[TRANSFER_HISTORY_PAGE_SIZE, TRANSFER_HISTORY_PAGE_SIZE]]);
    assert.deepEqual(result.transfers.map((t) => t.id), [15, 14, 13, 12, 11, 10, 9, 8, 7, 6]);
  });

  it("falls back to the first page on a bad page number", async () => {
    const { repo } = repoWith(5);
    for (const bad of [0, -3, 1.5, Number.NaN]) {
      const result = await listTransferHistoryUseCase(repo, bad);
      assert.equal(result.page, 1);
      assert.equal(result.transfers.length, 5);
    }
  });

  it("shows the last page when asked past the end", async () => {
    const { repo } = repoWith(12);
    const result = await listTransferHistoryUseCase(repo, 9);
    assert.equal(result.page, 2);
    assert.deepEqual(result.transfers.map((t) => t.id), [2, 1]);
  });

  it("has one empty page when there are no transfers", async () => {
    const { repo } = repoWith(0);
    const result = await listTransferHistoryUseCase(repo, 4);
    assert.equal(result.page, 1);
    assert.equal(result.pageCount, 1);
    assert.equal(result.transfers.length, 0);
  });
});
