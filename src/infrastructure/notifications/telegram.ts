import type { NotificationChannel } from "@/domain/repositories/notification-repository";

const API = "https://api.telegram.org";
// Telegram refuses messages longer than this.
const MAX_LENGTH = 4096;

const credentials = () => {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  return token && chatId ? { token, chatId } : null;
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

async function call<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const creds = credentials();
  if (!creds) throw new Error("Telegram no está configurado");
  const res = await fetch(`${API}/bot${creds.token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: creds.chatId, ...body }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
  // Only Telegram's own description: the URL (with the token) is never logged.
  if (!data?.ok) throw new Error(`Telegram respondió: ${data?.description ?? res.status}`);
  return data.result as T;
}

export const telegramChannel: NotificationChannel = {
  isConfigured: () => credentials() !== null,
  async send(html: string) {
    for (const part of splitMessage(html)) {
      await call("sendMessage", { text: part, parse_mode: "HTML", disable_web_page_preview: true });
    }
  },
};

// The group's name, to show "Conectado a Naveguz Pos" in the panel.
export async function telegramChatTitle(): Promise<string | null> {
  const chat = await call<{ title?: string; first_name?: string }>("getChat", {});
  return chat.title ?? chat.first_name ?? null;
}
