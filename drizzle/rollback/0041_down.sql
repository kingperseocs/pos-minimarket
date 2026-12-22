-- Rollback of 0041_audit_ip. Only the IP of each audit event is lost; the
-- events stay. Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0041_down.sql
ALTER TABLE "audit_events" DROP COLUMN IF EXISTS "ip";
