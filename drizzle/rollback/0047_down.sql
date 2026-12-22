-- Rollback of 0047_transfer_receipts. Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0047_down.sql
-- Warning: transfers still "in transit" keep their units out of the Almacén
-- and never reach the destination. Receive or resolve them first.
DROP TABLE IF EXISTS "stock_transfer_lots";
ALTER TABLE "stock_transfer_items" DROP CONSTRAINT IF EXISTS "stock_transfer_items_received_valid";
ALTER TABLE "stock_transfer_items" DROP COLUMN IF EXISTS "received_units";
ALTER TABLE "stock_transfer_items" DROP COLUMN IF EXISTS "shortage_reason";
ALTER TABLE "stock_transfer_items" DROP COLUMN IF EXISTS "shortage_status";
ALTER TABLE "stock_transfer_items" DROP COLUMN IF EXISTS "id_resolved_by";
ALTER TABLE "stock_transfer_items" DROP COLUMN IF EXISTS "resolved_at";
DROP INDEX IF EXISTS "stock_transfers_status_idx";
ALTER TABLE "stock_transfers" DROP COLUMN IF EXISTS "status";
ALTER TABLE "stock_transfers" DROP COLUMN IF EXISTS "id_received_by";
ALTER TABLE "stock_transfers" DROP COLUMN IF EXISTS "received_at";
ALTER TABLE "stock_transfers" DROP COLUMN IF EXISTS "receive_note";
DROP TYPE IF EXISTS "transfer_status";
DROP TYPE IF EXISTS "transfer_shortage_status";
DROP TYPE IF EXISTS "transfer_shortage_reason";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1797082435159;
