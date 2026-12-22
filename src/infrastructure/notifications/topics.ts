import { NOTICE_TOPICS, type NoticeTopic } from "@/domain/repositories/notification-repository";
import { db } from "@/infrastructure/db/client";
import { telegramTopics } from "@/infrastructure/db/schema";

export type TopicIds = Partial<Record<NoticeTopic, number>>;

// Read on every message is fine (a few per day), but a burst (a sale and
// its stock check) shouldn't ask twice: kept for a minute.
let cache: { at: number; ids: TopicIds } | null = null;
const TTL_MS = 60_000;

const isTopic = (key: string): key is NoticeTopic => (NOTICE_TOPICS as readonly string[]).includes(key);

export async function loadTopicIds(): Promise<TopicIds> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.ids;
  const rows = await db.select().from(telegramTopics);
  const ids: TopicIds = {};
  for (const row of rows) if (isTopic(row.key)) ids[row.key] = row.threadId;
  cache = { at: Date.now(), ids };
  return ids;
}

export async function saveTopicIds(ids: TopicIds) {
  const rows = Object.entries(ids).map(([key, threadId]) => ({ key, threadId: threadId! }));
  await db.transaction(async (tx) => {
    await tx.delete(telegramTopics);
    if (rows.length > 0) await tx.insert(telegramTopics).values(rows);
  });
  cache = null;
}
