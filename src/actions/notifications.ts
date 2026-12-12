"use server";

import {
  checkExpiryNotifications,
  checkStockNotifications,
} from "@/application/use-cases/notifications/check-notifications";
import { ValidationError } from "@/domain/errors";
import { requirePermission } from "@/infrastructure/auth/guards";
import { notificationDeps } from "@/infrastructure/notifications";
import { telegramChannel } from "@/infrastructure/notifications/telegram";
import { runAction, runDataAction } from "./action-result";

function ensureConfigured() {
  if (!telegramChannel.isConfigured()) {
    throw new ValidationError("Falta configurar TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID");
  }
}

// Telegram's refusals ("chat not found", "bot was kicked") are worth
// showing to the admin as they are.
async function viaTelegram<T>(work: () => Promise<T>) {
  try {
    return await work();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Telegram")) {
      throw new ValidationError(error.message);
    }
    throw error;
  }
}

export async function sendTestNotification() {
  return runAction(async () => {
    await requirePermission("manage");
    ensureConfigured();
    await viaTelegram(() =>
      telegramChannel.send("✅ <b>Prueba del Minimarket</b>: las notificaciones están conectadas."),
    );
  });
}

// "Revisar ahora": the same checks as after a sale and at 8 am, by hand.
export async function runNotificationChecks() {
  return runDataAction(async () => {
    await requirePermission("manage");
    ensureConfigured();
    return viaTelegram(async () => ({
      lots: await checkExpiryNotifications(notificationDeps),
      stock: await checkStockNotifications(notificationDeps),
    }));
  });
}
