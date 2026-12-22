import type { NoticeState } from "../services/notifications";

// Memory of the Telegram notices already sent ("stock:…" / "lot:…").
export interface NotificationRepository {
  listSent(prefix: "stock:" | "lot:"): Promise<Map<string, NoticeState>>;
  save(entries: { key: string; state: NoticeState }[]): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

// The group's topics (Telegram "Temas"): each kind of message has its own,
// so people can mute what they don't need.
export const NOTICE_TOPICS = ["alerts", "receptions", "transfers", "summary"] as const;
export type NoticeTopic = (typeof NOTICE_TOPICS)[number];

export interface SendOptions {
  // Without a topic (or before the topics exist) it goes to the general chat.
  topic?: NoticeTopic;
  // Arrives without sound: routine messages.
  silent?: boolean;
}

// Where the messages go (Telegram today).
export interface NotificationChannel {
  isConfigured(): boolean;
  // Throws when the channel refuses the message.
  send(html: string, options?: SendOptions): Promise<void>;
}
