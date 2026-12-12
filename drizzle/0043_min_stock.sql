ALTER TABLE "categories" ADD COLUMN "min_stock" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "min_stock" integer;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_min_stock_valid" CHECK ("categories"."min_stock" >= 0);--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_min_stock_valid" CHECK ("products"."min_stock" is null or "products"."min_stock" >= 0);