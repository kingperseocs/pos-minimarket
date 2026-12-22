-- Rollback of 0051_transfer_request_presentation: requests keep their units,
-- the pack they were asked in ("2 Cajas") is lost.
-- Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0051_down.sql
ALTER TABLE "transfer_request_items" DROP CONSTRAINT IF EXISTS "transfer_request_items_presentation_qty";
ALTER TABLE "transfer_request_items" DROP CONSTRAINT IF EXISTS "transfer_request_items_presentation_fk";
ALTER TABLE "transfer_request_items" DROP COLUMN IF EXISTS "quantity";
ALTER TABLE "transfer_request_items" DROP COLUMN IF EXISTS "id_presentation";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1797301457061;
