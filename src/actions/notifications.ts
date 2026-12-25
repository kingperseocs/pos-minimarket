"use server";

import {
  checkExpiryNotifications,
  checkStockNotifications,
} from "@/application/use-cases/notifications/check-notifications";
import { ValidationError } from "@/domain/errors";
import { requirePermission } from "@/infrastructure/auth/guards";
import { notificationDeps } from "@/infrastructure/notifications";
import { NOTICE_TOPICS, type NoticeTopic } from "@/domain/repositories/notification-repository";
import {
  createTelegramTopics,
  isTelegramEnabled,
  sendTopicTest,
  telegramChannel,
  telegramChatInfo,
} from "@/infrastructure/notifications/telegram";
import { loadTopicIds, saveTopicIds } from "@/infrastructure/notifications/topics";
import { runAction, runDataAction } from "./action-result";

function ensureConfigured() {
  if (!isTelegramEnabled()) {
    throw new ValidationError("Las notificaciones de Telegram están desactivadas");
  }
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
      if (/upgraded to a supergroup/i.test(error.message)) {
        throw new ValidationError(
          "El id del grupo cambió al activar los temas: actualiza TELEGRAM_CHAT_ID (lo ves en esta página).",
        );
      }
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

// "Crear temas": the bot makes 🚨 Alertas, 📦 Recepciones, 🔁 Traslados and
// ☀️ Resumen. Only the missing ones, unless `again` (someone deleted them).
export async function createNotificationTopics(again: boolean) {
  return runDataAction(async () => {
    await requirePermission("manage");
    ensureConfigured();
    return viaTelegram(async () => {
      const info = await telegramChatInfo();
      if (!info.isForum) {
        throw new ValidationError("Primero activa los Temas en el grupo de Telegram (Editar → Temas).");
      }
      if (!info.botCanManageTopics) {
        throw new ValidationError("El bot debe ser administrador del grupo con permiso de Gestionar temas.");
      }
      const existing = again ? {} : await loadTopicIds();
      const ids = await createTelegramTopics(existing);
      await saveTopicIds(ids);
      return { created: NOTICE_TOPICS.filter((t) => !existing[t]).length };
    });
  });
}

// "Probar" next to a topic.
export async function testNotificationTopic(topic: unknown) {
  return runAction(async () => {
    await requirePermission("manage");
    ensureConfigured();
    if (!(NOTICE_TOPICS as readonly unknown[]).includes(topic)) {
      throw new ValidationError("Tema no válido");
    }
    await viaTelegram(() => sendTopicTest(topic as NoticeTopic));
  });
}
