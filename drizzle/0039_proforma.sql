ALTER TYPE "public"."sale_document_type" ADD VALUE 'proforma';--> statement-breakpoint
ALTER TABLE "e_invoicing_settings" ADD COLUMN "proforma_series" text DEFAULT 'P001' NOT NULL;