import { after } from "next/server";
import { CHANGED_EVENT } from "@/lib/realtime-topics";

type Config = { url: string; key: string };

function config(): Config | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? { url: url.replace(/\/+$/, ""), key } : null;
}

// The HTTP request that tells Supabase Realtime to ping a channel: no
// payload, only "changed" (nothing about the stock leaves the server).
export function broadcastRequest(cfg: Config, topic: string) {
  return {
    url: `${cfg.url}/realtime/v1/api/broadcast`,
    init: {
      method: "POST",
      headers: {
        apikey: cfg.key,
        // The new publishable keys (sb_publishable_…) go only as apikey; the
        // legacy anon key is a JWT and also travels as Bearer.
        ...(cfg.key.startsWith("eyJ") ? { Authorization: `Bearer ${cfg.key}` } : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messages: [{ topic, event: CHANGED_EVENT, payload: {} }] }),
    } satisfies RequestInit,
  };
}

// After a transfer or request changes: open screens refresh at once. Runs
// once the response is sent and never breaks the operation (the screens
// also refresh on their own every 30 s).
export function broadcastChangeLater(topic: string) {
  const cfg = config();
  if (!cfg) return;
  after(async () => {
    try {
      const { url, init } = broadcastRequest(cfg, topic);
      const res = await fetch(url, init);
      // Only the status: the key is never logged.
      if (!res.ok) console.error("Realtime broadcast failed", res.status);
    } catch (error) {
      console.error("Realtime broadcast failed", error instanceof Error ? error.message : error);
    }
  });
}
