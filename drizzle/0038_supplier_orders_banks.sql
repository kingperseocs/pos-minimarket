ALTER TABLE "suppliers" ADD COLUMN "order_days" integer[] DEFAULT '{}'::integer[] NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "order_time_from" text;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "order_time_to" text;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "banks" text;--> statement-breakpoint
-- The saved bank accounts become the free-text "Bancos" field, in their
-- order: "BCP 1911234567012 CCI 00219100123456701250, BBVA 0011…".
UPDATE "suppliers" AS s
SET "banks" = a.banks
FROM (
  SELECT "id_supplier",
    string_agg(
      "bank" || ' ' || "account_number" || coalesce(' CCI ' || "cci", ''),
      ', ' ORDER BY "sort_order", "id_supplier_bank_account"
    ) AS banks
  FROM "supplier_bank_accounts"
  GROUP BY "id_supplier"
) AS a
WHERE s."id_supplier" = a."id_supplier";--> statement-breakpoint
DROP TABLE "supplier_bank_accounts" CASCADE;
