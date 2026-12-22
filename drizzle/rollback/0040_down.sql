-- Rollback of 0040_worker_badge_photo. The photos stay in the bucket
-- (workers/…); only the link from each worker is lost. Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0040_down.sql
ALTER TABLE "workers" DROP COLUMN IF EXISTS "badge_photo_key";
