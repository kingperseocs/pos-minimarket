-- Rollback of 0049_telegram_topics: the bot forgets its topics (messages go
-- to the group's general chat). Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0049_down.sql
DROP TABLE IF EXISTS "telegram_topics";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1797180158999;
