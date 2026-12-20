import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { StockTransfer } from "../entities/receiving";
import type { TransferRequest } from "../entities/receiving";
import {
  transferDispatchedNotice,
  transferReceivedNotice,
  staleTransfers,
  staleTransfersNotice,
  transferRequestedNotice,
  transferShortageResolvedNotice,
} from "./transfer-notices";

const transfer = (patch: Partial<StockTransfer> = {}): StockTransfer => ({
  id: 34,
  createdAt: new Date("2026-12-12T15:00:00Z"),
  toLocationId: 2,
  fromName: "Almacén",
  toName: "Tienda",
  note: null,
  createdByName: "Luis",
  requestIds: [],
  requestPriority: null,
  status: "in_transit",
  receivedAt: null,
  receivedByName: null,
  receiveNote: null,
  lines: [
    { itemId: 1, productId: 1, productName: "Agua <San Luis>", units: 15, receivedUnits: null, shortageReason: null, shortageStatus: null },
    { itemId: 2, productId: 2, productName: "Gaseosa", units: 10, receivedUnits: null, shortageReason: null, shortageStatus: null },
  ],
  ...patch,
});

describe("transfer notices", () => {
  it("announces a transfer on its way, with the store's own names", () => {
    const text = transferDispatchedNotice(transfer());
    assert.ok(text.startsWith("🔁 <b>Traslado #34 · Almacén-Home → Corpac-Hco</b>"));
    assert.ok(text.includes("Por: Luis · 12/12 10:00"));
    assert.ok(text.includes("• Agua &lt;San Luis&gt; — 15 und"));
    assert.ok(text.includes("Total: 2 productos · 25 und"));
    assert.ok(text.includes("Corpac-Hco debe revisarlo"));
  });

  it("says everything arrived", () => {
    const text = transferReceivedNotice(
      transfer({
        status: "received",
        receivedByName: "Carla",
        lines: transfer().lines.map((l) => ({ ...l, receivedUnits: l.units })),
      }),
    );
    assert.ok(text.startsWith("✅ <b>Traslado #34 recibido conforme en Corpac-Hco</b>"));
    assert.ok(text.includes("Revisó Carla · 2 productos, 25 unidades. ¡Todo llegó bien!"));
  });

  it("lists what is missing and why", () => {
    const [water, soda] = transfer().lines;
    const text = transferReceivedNotice(
      transfer({
        status: "received_with_shortage",
        receivedByName: "Carla",
        lines: [
          { ...water, receivedUnits: 14, shortageReason: "lost", shortageStatus: "open" },
          { ...soda, receivedUnits: 10 },
        ],
      }),
    );
    assert.ok(text.startsWith("⚠️ <b>Traslado #34 recibido con faltantes en Corpac-Hco</b>"));
    assert.ok(text.includes("faltan 1 unidad."));
    assert.ok(text.includes("❌ Agua &lt;San Luis&gt;: llegaron <b>14 de 15</b> (falta 1 · se perdió en el camino)"));
    assert.ok(text.includes("✅ Gaseosa × 10"));
  });

  const request: TransferRequest = {
    id: 12,
    createdAt: new Date("2026-12-12T14:00:00Z"),
    toLocationId: 2,
    toName: "Tienda",
    note: "Para el fin de semana",
    status: "pending",
    priority: "high",
    requestedById: 3,
    requestedByName: "Ana",
    transferId: null,
    lines: [
      { productId: 1, productName: "Agua <San Luis>", units: 15, presentationId: null, presentationName: null, quantity: null },
      { productId: 2, productName: "Gaseosa", units: 12, presentationId: 4, presentationName: "Paquete x6", quantity: 2 },
      { productId: 3, productName: "Galletas", units: 5, presentationId: null, presentationName: null, quantity: null },
    ],
  };

  it("announces the admin's request to the Almacén", () => {
    const text = transferRequestedNotice(request);
    assert.ok(text.startsWith("📝 <b>Pedido #12 para Almacén-Home → Corpac-Hco</b>"));
    assert.ok(text.includes("🔴 <b>Prioridad alta</b>"));
    assert.ok(text.includes("Lo pidió Ana · 3 productos, 32 unidades."));
    assert.ok(text.includes("• Gaseosa × 2 Paquetes (12 unds)"));
    assert.ok(text.includes("• Galletas × 5 unds"));
  });

  it("says which request it fulfils and what was sent short", () => {
    const text = transferDispatchedNotice(transfer({ requestIds: [12] }), [request]);
    assert.ok(text.includes("Por: Luis · 12/12 10:00 · Pedido #12 (🔴 prioridad alta)"));
    assert.ok(text.includes("❗ Gaseosa: se enviaron 10 de 12"));
    assert.ok(text.includes("❗ Galletas: no se envió (se pidieron 5)"));
    assert.ok(!text.includes("Agua &lt;San Luis&gt;: se enviaron"));
  });

  it("names every request one transfer closed, with the highest priority", () => {
    const other = { ...request, id: 14, priority: "low" as const, lines: [request.lines[0]] };
    const text = transferDispatchedNotice(transfer({ requestIds: [12, 14] }), [request, other]);
    assert.ok(text.includes("Pedidos #12 y #14 (🔴 prioridad alta)"));
  });

  it("tells how a shortage was resolved", () => {
    const text = transferShortageResolvedNotice({
      transferId: 34,
      productName: "Agua",
      missing: 1,
      status: "written_off",
      byName: "Ana",
      note: null,
    });
    assert.equal(
      text,
      "🗑️ <b>Faltante del traslado #34 resuelto</b> (Ana)\nAgua × 1: se registró como merma · Merma.",
    );
  });

  it("reminds transfers left on their way too long", () => {
    const now = new Date("2026-12-12T18:30:00Z");
    const list = [
      transfer({ id: 1, createdAt: new Date("2026-12-12T15:00:00Z") }),
      transfer({ id: 2, createdAt: new Date("2026-12-12T17:45:00Z") }),
      transfer({ id: 3, createdAt: new Date("2026-12-10T15:00:00Z"), status: "received" }),
    ];
    const stale = staleTransfers(list, now);
    assert.deepEqual(stale.map((t) => t.id), [1]);
    const text = staleTransfersNotice(stale, now)!;
    assert.ok(text.startsWith("⏳ <b>1 traslado sin confirmar</b>"));
    assert.ok(text.includes("Traslado #1 a Corpac-Hco: lleva 3 horas en camino (despachó Luis)"));
    assert.equal(staleTransfersNotice([], now), null);
  });

  it("shows the first 5 products and how many more", () => {
    const lines = Array.from({ length: 7 }, (_, i) => ({
      ...transfer().lines[0],
      itemId: i + 1,
      productId: i + 1,
      productName: `Producto ${i + 1}`,
      units: 2,
    }));
    const text = transferDispatchedNotice(transfer({ lines }));
    assert.ok(text.includes("• Producto 5 — 2 und"));
    assert.ok(!text.includes("Producto 6"));
    assert.ok(text.includes("+ 2 productos más"));
    assert.ok(text.includes("Total: 7 productos · 14 und"));
  });
});
