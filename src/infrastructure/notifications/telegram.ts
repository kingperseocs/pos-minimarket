import {
  NOTICE_TOPICS,
  type NoticeTopic,
  type NotificationChannel,
  type SendOptions,
} from "@/domain/repositories/notification-repository";
// Topics live in the database; loaded on send so this file (and its tests)
// doesn't open a connection just by being imported.
import type { TopicIds } from "./topics";
const loadTopicIds = async () => (await import("./topics")).loadTopicIds();

const API = "https://api.telegram.org";
// Telegram refuses messages longer than this.
const MAX_LENGTH = 4096;

// The off switch: TELEGRAM_ENABLED=false stops every message and keeps the
// credentials. Unset means on.
export const isTelegramEnabled = () =>
  process.env.TELEGRAM_ENABLED?.trim().toLowerCase() !== "false";

const credentials = () => {
  if (!isTelegramEnabled()) return null;
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  return token && chatId ? { token, chatId } : null;
};

// The group's topics, as the bot creates them: name (with its emoji) and colour.
export const TOPICS: Record<NoticeTopic, { name: string; color: number }> = {
  alerts: { name: "🚨 Alertas", color: 16478047 },
  receptions: { name: "📦 Recepciones", color: 7322096 },
  transfers: { name: "🔁 Traslados", color: 13338331 },
  summary: { name: "☀️ Resumen", color: 16766590 },
};

// Splits on line breaks so no line (and no HTML tag) is cut in half.
export function splitMessage(text: string, max = MAX_LENGTH): string[] {
  const parts: string[] = [];
  let current = "";
  for (const line of text.split("\n")) {
    const next = current ? `${current}\n${line}` : line;
    if (next.length > max && current) {
      parts.push(current);
      current = line.slice(0, max);
    } else {
      current = next.slice(0, max);
    }
  }
  if (current) parts.push(current);
  return parts;
}

export class TelegramError extends Error {
  constructor(
    message: string,
    // When the group became a supergroup (topics turned on), its new id.
    readonly migrateToChatId: number | null = null,
  ) {
    super(message);
  }
}

async function call<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const creds = credentials();
  if (!creds) throw new TelegramError("Telegram no está configurado");
  const res = await fetch(`${API}/bot${creds.token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: creds.chatId, ...body }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json().catch(() => null)) as {
    ok?: boolean;
    result?: T;
    description?: string;
    parameters?: { migrate_to_chat_id?: number };
  } | null;
  // Only Telegram's own description: the URL (with the token) is never logged.
  if (!data?.ok) {
    throw new TelegramError(
      `Telegram respondió: ${data?.description ?? res.status}`,
      data?.parameters?.migrate_to_chat_id ?? null,
    );
  }
  return data.result as T;
}

// A topic someone deleted or closed: the message goes to the general chat.
const isTopicGone = (error: unknown) =>
  error instanceof Error && /thread|topic/i.test(error.message);

// The thread a message goes to, or none (general chat). Pure, for the tests.
export function threadFor(ids: TopicIds, topic?: NoticeTopic) {
  return topic ? ids[topic] : undefined;
}

export const telegramChannel: NotificationChannel = {
  isConfigured: () => credentials() !== null,
  async send(html: string, options: SendOptions = {}) {
    const thread = threadFor(await loadTopicIds().catch(() => ({})), options.topic);
    for (const part of splitMessage(html)) {
      const body = {
        text: part,
        parse_mode: "HTML",
        disable_web_page_preview: true,
        disable_notification: options.silent ?? false,
      };
      try {
        await call("sendMessage", thread ? { ...body, message_thread_id: thread } : body);
      } catch (error) {
        if (!thread || !isTopicGone(error)) throw error;
        await call("sendMessage", body);
      }
    }
  },
};

export interface TelegramChatInfo {
  title: string | null;
  // Topics turned on in the group.
  isForum: boolean;
  // The bot can create topics (admin with "Gestionar temas").
  botCanManageTopics: boolean;
}

// The group as the panel shows it: name, topics on, bot admin.
export async function telegramChatInfo(): Promise<TelegramChatInfo> {
  const [chat, me] = await Promise.all([
    call<{ title?: string; first_name?: string; is_forum?: boolean }>("getChat", {}),
    call<{ id: number }>("getMe", {}),
  ]);
  // A group that turned on topics still answers getChat with its old id;
  // only writing to it says where it moved (throws TelegramError with the
  // new id). "typing…" for a second, nothing is posted.
  if (chat.is_forum !== true) await call("sendChatAction", { action: "typing" });
  const member = await call<{ status: string; can_manage_topics?: boolean }>("getChatMember", {
    user_id: me.id,
  }).catch(() => null);
  return {
    title: chat.title ?? chat.first_name ?? null,
    isForum: chat.is_forum === true,
    botCanManageTopics:
      member?.status === "creator" || (member?.status === "administrator" && member.can_manage_topics === true),
  };
}

// Creates the four topics (only the missing ones) and returns every id.
export async function createTelegramTopics(existing: TopicIds): Promise<TopicIds> {
  const ids: TopicIds = { ...existing };
  for (const topic of NOTICE_TOPICS) {
    if (ids[topic]) continue;
    const created = await call<{ message_thread_id: number }>("createForumTopic", {
      name: TOPICS[topic].name,
      icon_color: TOPICS[topic].color,
    });
    ids[topic] = created.message_thread_id;
  }
  return ids;
}

// A short message in one topic, from the panel's "Probar".
export async function sendTopicTest(topic: NoticeTopic) {
  await telegramChannel.send(`✅ <b>Prueba</b>: los mensajes de ${TOPICS[topic].name} llegan aquí.`, {
    topic,
    silent: true,
  });
}
