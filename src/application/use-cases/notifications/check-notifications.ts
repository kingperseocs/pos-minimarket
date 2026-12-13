import type { InventoryRepository } from "@/domain/repositories/inventory-repository";
import type {
  NotificationChannel,
  NotificationRepository,
} from "@/domain/repositories/notification-repository";
import { expiryInfo } from "@/domain/services/expiry";
import {
  diffNotifications,
  formatDailySummary,
  formatNotices,
  formatRestocked,
  lotKey,
  type Notice,
  restockedNames,
  stockKey,
} from "@/domain/services/notifications";
import { lowStockAlerts } from "@/domain/services/stock-alert";
import { storeDateKey } from "@/domain/value-objects/store-time";

export interface NotificationDeps {
  inventory: InventoryRepository;
  notifications: NotificationRepository;
  channel: NotificationChannel;
}

// Products at or under their minimum, one notice per product and place.
async function currentStockNotices(inventory: InventoryRepository) {
  const [locations, stock] = await Promise.all([inventory.listLocations(), inventory.listStock()]);
  return { stock, notices: stockNotices(locations, stock) };
}

function stockNotices(
  locations: Awaited<ReturnType<InventoryRepository["listLocations"]>>,
  stock: Awaited<ReturnType<InventoryRepository["listStock"]>>,
): Notice[] {
  const store = locations.find((l) => l.kind === "store");
  const warehouse = locations.find((l) => l.kind === "warehouse");
  return lowStockAlerts(stock, { storeId: store?.id, warehouseId: warehouse?.id }).flatMap((a) => {
    const location = a.place === "store" ? store : warehouse;
    if (!location) return [];
    return [
      {
        kind: "stock" as const,
        key: stockKey(a.productId, location.id),
        state: a.state,
        productName: a.productName,
        place: a.place,
        locationName: location.name,
        units: a.units,
        minStock: a.minStock,
      },
    ];
  });
}

// Lots inside their category's warning window or already expired.
async function currentLotNotices(inventory: InventoryRepository, now: Date): Promise<Notice[]> {
  const todayKey = storeDateKey(now);
  const lots = await inventory.listExpiringLots(todayKey);
  return lots.flatMap((lot) => {
    const { status, daysLeft } = expiryInfo(lot.expiresAt, todayKey, lot.warningDays);
    if (status === "ok" || lot.quantity <= 0) return [];
    return [
      {
        kind: "lot" as const,
        key: lotKey(lot.lotId),
        state: status,
        productName: lot.productName,
        locationName: lot.locationName,
        units: lot.quantity,
        expiresAt: lot.expiresAt,
        daysLeft,
      },
    ];
  });
}

// Sends what is new or worse in one message (🚨 Alertas, with sound) and
// keeps the memory in step. A notice is remembered only after Telegram
// accepted it, so a failure is retried on the next check. Stock alerts that
// got solved go out as "✅ Con stock" (no sound).
async function dispatch(
  deps: NotificationDeps,
  prefix: "stock:" | "lot:",
  current: Notice[],
  stock: Awaited<ReturnType<InventoryRepository["listStock"]>> = [],
) {
  const sent = await deps.notifications.listSent(prefix);
  const diff = diffNotifications(current, sent);
  let delivered = 0;
  if (diff.toSend.length > 0 && deps.channel.isConfigured()) {
    await deps.channel.send(formatNotices(diff.toSend), { topic: "alerts" });
    await deps.notifications.save(diff.toSend.map((n) => ({ key: n.key, state: n.state })));
    delivered = diff.toSend.length;
  }
  await deps.notifications.save(diff.toUpdate);
  if (diff.toClear.length > 0) {
    const restocked = formatRestocked(restockedNames(diff.toClear, stock));
    if (restocked && deps.channel.isConfigured()) {
      // A failure here doesn't block the memory: it is only good news.
      await deps.channel.send(restocked, { topic: "alerts", silent: true }).catch(() => undefined);
    }
    await deps.notifications.remove(diff.toClear);
  }
  return delivered;
}

export async function checkStockNotifications(deps: NotificationDeps) {
  const { stock, notices } = await currentStockNotices(deps.inventory);
  return dispatch(deps, "stock:", notices, stock);
}

export async function checkExpiryNotifications(deps: NotificationDeps, now = new Date()) {
  return dispatch(deps, "lot:", await currentLotNotices(deps.inventory, now));
}

// The 8 am message with everything still pending. False when there was
// nothing to say (or no channel).
export async function sendDailySummary(deps: NotificationDeps, now = new Date()) {
  if (!deps.channel.isConfigured()) return false;
  const [{ notices: stock }, lots] = await Promise.all([
    currentStockNotices(deps.inventory),
    currentLotNotices(deps.inventory, now),
  ]);
  const text = formatDailySummary(stock, lots);
  if (!text) return false;
  await deps.channel.send(text, { topic: "summary", silent: true });
  return true;
}
