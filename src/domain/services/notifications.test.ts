import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  diffNotifications,
  escapeHtml,
  formatDailySummary,
  formatNotices,
  formatRestocked,
  type Notice,
  type NoticeState,
  restockedNames,
} from "./notifications";

const stock = (key: string, state: "low" | "critical" | "out", units = 3): Notice => ({
  kind: "stock",
  key,
  state,
  productName: "Agua Cielo",
  place: "store",
  locationName: "Tienda",
  units,
  minStock: 12,
});
const lot = (key: string, state: "soon" | "expired", daysLeft = 7): Notice => ({
  kind: "lot",
  key,
  state,
  productName: "Yogurt <Fresa>",
  locationName: "Tienda",
  units: 12,
  expiresAt: "2026-12-16",
  daysLeft,
});
const sent = (entries: [string, NoticeState][]) => new Map(entries);

describe("diffNotifications", () => {
  it("sends what is new", () => {
    const diff = diffNotifications([stock("stock:1:2", "low")], sent([]));
    assert.deepEqual(diff.toSend.map((n) => n.key), ["stock:1:2"]);
    assert.deepEqual(diff.toClear, []);
  });

  it("does not repeat the same state", () => {
    const diff = diffNotifications([stock("stock:1:2", "low")], sent([["stock:1:2", "low"]]));
    assert.deepEqual(diff, { toSend: [], toUpdate: [], toClear: [] });
  });

  it("sends again when it gets worse", () => {
    const diff = diffNotifications([stock("stock:1:2", "out")], sent([["stock:1:2", "low"]]));
    assert.equal(diff.toSend.length, 1);
  });

  it("only updates the memory when it gets better but is still a problem", () => {
    const diff = diffNotifications([stock("stock:1:2", "low")], sent([["stock:1:2", "out"]]));
    assert.deepEqual(diff.toSend, []);
    assert.deepEqual(diff.toUpdate, [{ key: "stock:1:2", state: "low" }]);
  });

  it("clears what was solved, re-arming it", () => {
    const diff = diffNotifications([], sent([["stock:1:2", "critical"]]));
    assert.deepEqual(diff.toClear, ["stock:1:2"]);
  });

  it("treats soon → expired as worse", () => {
    const diff = diffNotifications([lot("lot:9", "expired", -1)], sent([["lot:9", "soon"]]));
    assert.equal(diff.toSend.length, 1);
  });
});

describe("formatNotices", () => {
  it("groups the most urgent first and escapes names", () => {
    const text = formatNotices([stock("a", "low"), lot("b", "soon"), stock("c", "out", 0)]);
    assert.ok(text.indexOf("Agotado") < text.indexOf("Bajo"));
    assert.ok(text.indexOf("Bajo") < text.indexOf("Por vencer"));
    assert.ok(text.includes("Yogurt &lt;Fresa&gt;"));
    assert.ok(text.includes("quedan 3 (mín. 12). Pídelo a Almacén-Home desde la campanita 🔔."));
    assert.ok(text.includes("vencen el 16/12 (en 7 días)"));
  });

  it("escapes &, < and >", () => {
    assert.equal(escapeHtml("A & <b>"), "A &amp; &lt;b&gt;");
  });
});

describe("formatDailySummary", () => {
  it("is null when nothing is pending", () => {
    assert.equal(formatDailySummary([], []), null);
  });

  it("counts products, out of stock and lots", () => {
    const text = formatDailySummary([stock("a", "out", 0)], [lot("b", "expired", -1), lot("c", "soon")]);
    assert.ok(text?.includes("1 por acabarse (1 agotado) · 1 lote vencido · 1 lote por vencer"));
  });
});

describe("urgent headings and restocked products", () => {
  it("marks the urgent groups with ❗", () => {
    const text = formatNotices([stock("a", "out", 0), stock("b", "critical", 2), stock("c", "low")]);
    assert.ok(text.includes("❗🔴 <b>Agotado</b>"));
    assert.ok(text.includes("❗🟠 <b>Crítico</b>"));
    assert.ok(text.includes("⚠️ <b>Bajo</b>") && !text.includes("❗⚠️"));
  });

  it("names the products back in stock, once each, skipping the turned-off ones", () => {
    const products = [
      { productId: 1, productName: "Galleta Ritz", isActive: true, trackStock: true },
      { productId: 2, productName: "Agua <Cielo>", isActive: true, trackStock: true },
      { productId: 3, productName: "Descontinuado", isActive: false, trackStock: true },
    ];
    const names = restockedNames(["stock:1:2", "stock:1:1", "stock:2:2", "stock:3:2", "lot:9"], products);
    assert.deepEqual(names, ["Galleta Ritz", "Agua <Cielo>"]);
    assert.equal(formatRestocked(names), "✅ <b>Con stock:</b> Galleta Ritz, Agua &lt;Cielo&gt;");
    assert.equal(formatRestocked([]), null);
  });
});
