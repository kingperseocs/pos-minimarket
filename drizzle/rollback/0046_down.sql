-- Rollback of 0046_critical_stock: the critical levels typed in are lost. Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0046_down.sql
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_critical_stock_valid";
ALTER TABLE "categories" DROP CONSTRAINT IF EXISTS "categories_critical_stock_valid";
ALTER TABLE "products" DROP COLUMN IF EXISTS "critical_stock";
ALTER TABLE "categories" DROP COLUMN IF EXISTS "critical_stock";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1797079031727;
