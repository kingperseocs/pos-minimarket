-- Rollback of 0044_notifications_sent: the memory of sent Telegram notices
-- is lost (the next check sends the current ones again). Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0044_down.sql
DROP TABLE IF EXISTS "notifications_sent";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1796864109296;
