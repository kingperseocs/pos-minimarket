import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { StockTransfer } from "@/domain/entities/receiving";
import type { NotificationChannel } from "@/domain/repositories/notification-repository";
import type { ReceivingRepository } from "@/domain/repositories/receiving-repository";
import { remindStaleTransfersUseCase } from "./receive-transfer";

const transfer = (id: number, createdAt: string): StockTransfer => ({
  id,
  createdAt: new Date(createdAt),
  toLocationId: 2,
  fromName: "Almacén",
  toName: "Tienda",
  note: null,
  createdByName: "Luis",
  requestId: null,
  requestPriority: null,
  status: "in_transit",
  receivedAt: null,
  receivedByName: null,
  receiveNote: null,
  lines: [],
});

function setup(list: StockTransfer[], configured = true) {
  const sent: string[] = [];
  const receiving = { listTransfers: async () => list } as unknown as ReceivingRepository;
  const channel: NotificationChannel = {
    isConfigured: () => configured,
    send: async (html) => {
      sent.push(html);
    },
  };
  return { deps: { receiving, channel }, sent };
}

describe("remindStaleTransfersUseCase", () => {
  const now = new Date("2026-12-12T18:00:00Z");

  it("reminds only the transfers on their way for over 2 hours", async () => {
    const { deps, sent } = setup([
      transfer(1, "2026-12-12T13:00:00Z"),
      transfer(2, "2026-12-12T17:30:00Z"),
    ]);
    assert.equal(await remindStaleTransfersUseCase(deps, now), 1);
    assert.equal(sent.length, 1);
    assert.ok(sent[0].includes("Traslado #1"));
    assert.ok(!sent[0].includes("Traslado #2"));
  });

  it("sends nothing when all is recent or Telegram isn't set up", async () => {
    const recent = setup([transfer(2, "2026-12-12T17:30:00Z")]);
    assert.equal(await remindStaleTransfersUseCase(recent.deps, now), 0);
    assert.equal(recent.sent.length, 0);
    const off = setup([transfer(1, "2026-12-12T13:00:00Z")], false);
    assert.equal(await remindStaleTransfersUseCase(off.deps, now), 0);
  });
});
