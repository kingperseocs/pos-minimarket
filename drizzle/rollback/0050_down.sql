-- Rollback of 0050_transfer_request_priority: the requests' priority is lost.
-- Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0050_down.sql
ALTER TABLE "transfer_requests" DROP COLUMN IF EXISTS "priority";
DROP TYPE IF EXISTS "transfer_request_priority";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1797183145236;
