-- Rollback of 0039_proforma.
-- Postgres can't drop a value from an enum: 'proforma' stays in
-- sale_document_type. Convert or delete the proforma documents first if the
-- app goes back to a version without them:
--   DELETE FROM sale_documents WHERE doc_type = 'proforma';
ALTER TABLE "e_invoicing_settings" DROP COLUMN IF EXISTS "proforma_series";
