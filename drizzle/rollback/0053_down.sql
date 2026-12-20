-- Rollback of 0053_multi_request_transfer: one transfer closes one request again.
-- Fails (on purpose) if a transfer already closed several requests: unlink
-- or review those first.
-- Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0053_down.sql
DROP INDEX IF EXISTS "transfer_requests_transfer_idx";
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_id_transfer_unique" UNIQUE ("id_transfer");
