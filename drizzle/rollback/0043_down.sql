-- Rollback of 0043_min_stock: the minimums typed in are lost. Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0043_down.sql
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_min_stock_valid";
ALTER TABLE "categories" DROP CONSTRAINT IF EXISTS "categories_min_stock_valid";
ALTER TABLE "products" DROP COLUMN IF EXISTS "min_stock";
ALTER TABLE "categories" DROP COLUMN IF EXISTS "min_stock";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1796837763965;
