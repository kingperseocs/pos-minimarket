-- Rollback of 0052_counter_stock: the kiosk's stock stays whole; what was on
-- the counter (mostrador), its kardex and the counter minimums are lost.
-- Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0052_down.sql
ALTER TABLE "stock_levels" DROP CONSTRAINT IF EXISTS "stock_levels_counter_valid";
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_counter_min_valid";
ALTER TABLE "categories" DROP CONSTRAINT IF EXISTS "categories_counter_min_valid";
DROP TABLE IF EXISTS "counter_movements";
DROP TYPE IF EXISTS "public"."counter_movement_type";
ALTER TABLE "stock_levels" DROP COLUMN IF EXISTS "counter_quantity";
ALTER TABLE "products" DROP COLUMN IF EXISTS "counter_min";
ALTER TABLE "categories" DROP COLUMN IF EXISTS "counter_min";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1797432609553;
