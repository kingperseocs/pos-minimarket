"use client";

import { createClient } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { CHANGED_EVENT, TRANSFERS_TOPIC } from "@/lib/realtime-topics";

const FALLBACK_MS = 30_000;
const DEBOUNCE_MS = 1_000;

// Keeps the open screen up to date: Supabase Realtime pings it the moment a
// transfer or request changes (a websocket; no data travels, the page just
// re-reads what it's allowed to). Without Realtime configured, or while the
// socket is down, it refreshes every 30 s while the tab is visible.
export function LiveRefresh({
  topic = TRANSFERS_TOPIC,
  onChange,
}: {
  topic?: string;
  // Extra work on each ping (e.g. re-read the till's incoming transfers).
  onChange?: () => void;
}) {
  const router = useRouter();
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        router.refresh();
        onChangeRef.current?.();
      }, DEBOUNCE_MS);
    };

    let live = false;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const client = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
    const channel = client
      ?.channel(topic)
      .on("broadcast", { event: CHANGED_EVENT }, refresh)
      .subscribe((status) => {
        live = status === "SUBSCRIBED";
      });

    // Safety net: no Realtime, or the socket dropped.
    const poll = setInterval(() => {
      if (!live && document.visibilityState === "visible") refresh();
    }, FALLBACK_MS);

    return () => {
      clearInterval(poll);
      if (timer) clearTimeout(timer);
      if (client && channel) void client.removeChannel(channel);
    };
  }, [router, topic]);

  return null;
}
