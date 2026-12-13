-- Rollback of 0048_transfer_requests: the admin's transfer requests are lost
-- (the transfers themselves stay). Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0048_down.sql
DROP TABLE IF EXISTS "transfer_request_items";
DROP TABLE IF EXISTS "transfer_requests";
DROP TYPE IF EXISTS "transfer_request_status";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1797083898791;
