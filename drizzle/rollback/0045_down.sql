-- Rollback of 0045_sale_item_promo: the percentage each sold line took is
-- lost (the soles discounted stay). Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0045_down.sql
ALTER TABLE "sale_items" DROP CONSTRAINT IF EXISTS "sale_items_id_promo_discount_promo_discounts_id_promo_discount_";
ALTER TABLE "sale_items" DROP COLUMN IF EXISTS "promo_discount_percent";
ALTER TABLE "sale_items" DROP COLUMN IF EXISTS "id_promo_discount";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1796866245948;
