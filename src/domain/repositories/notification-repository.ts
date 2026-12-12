import type { NoticeState } from "../services/notifications";

// Memory of the Telegram notices already sent ("stock:…" / "lot:…").
export interface NotificationRepository {
  listSent(prefix: "stock:" | "lot:"): Promise<Map<string, NoticeState>>;
  save(entries: { key: string; state: NoticeState }[]): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

// Where the messages go (Telegram today).
export interface NotificationChannel {
  isConfigured(): boolean;
  // Throws when the channel refuses the message.
  send(html: string): Promise<void>;
}
