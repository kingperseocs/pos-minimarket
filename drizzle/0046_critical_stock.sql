ALTER TABLE "categories" ADD COLUMN "critical_stock" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "critical_stock" integer;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_critical_stock_valid" CHECK ("categories"."critical_stock" is null or ("categories"."critical_stock" >= 0 and "categories"."critical_stock" < "categories"."min_stock"));--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_critical_stock_valid" CHECK ("products"."critical_stock" is null or "products"."critical_stock" >= 0);