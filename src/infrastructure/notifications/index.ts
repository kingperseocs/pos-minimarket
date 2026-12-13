import { after } from "next/server";
import {
  checkStockNotifications,
  type NotificationDeps,
} from "@/application/use-cases/notifications/check-notifications";
import type { NoticeTopic } from "@/domain/repositories/notification-repository";
import { inventoryRepository, notificationRepository } from "@/infrastructure/repositories";
import { telegramChannel } from "./telegram";

export const notificationDeps: NotificationDeps = {
  inventory: inventoryRepository,
  notifications: notificationRepository,
  channel: telegramChannel,
};

// After a sale, transfer, reception or count is saved: check the stock and
// tell Telegram what started running out. Runs once the response is sent,
// so nobody waits, and a Telegram failure never breaks the operation.
export function notifyStockChangesLater() {
  if (!telegramChannel.isConfigured()) return;
  after(async () => {
    try {
      await checkStockNotifications(notificationDeps);
    } catch (error) {
      console.error("No se pudo avisar por Telegram", error instanceof Error ? error.message : error);
    }
  });
}

// One message for the Telegram group (a reception, a transfer dispatched,
// received…), in its topic and without sound unless it says so. Sent once
// the response is out; never breaks the operation.
export function sendNoticeLater(
  topic: NoticeTopic,
  build: () => Promise<string | { html: string; silent: boolean } | null>,
) {
  if (!telegramChannel.isConfigured()) return;
  after(async () => {
    try {
      const notice = await build();
      if (!notice) return;
      const { html, silent } = typeof notice === "string" ? { html: notice, silent: true } : notice;
      await telegramChannel.send(html, { topic, silent });
    } catch (error) {
      console.error("No se pudo avisar por Telegram", error instanceof Error ? error.message : error);
    }
  });
}
