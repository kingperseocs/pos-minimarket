-- Rollback of 0042_locations. Photos stay in the bucket (locations/…); only
-- their links and the new data of each point are lost. Run by hand:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f drizzle/rollback/0042_down.sql
-- The 'vending' value of location_kind is not removed (Postgres can't drop
-- an enum value); move or deactivate those points before rolling back.
DROP TABLE IF EXISTS "location_photos";
ALTER TABLE "locations"
  DROP COLUMN IF EXISTS "description",
  DROP COLUMN IF EXISTS "address",
  DROP COLUMN IF EXISTS "reference",
  DROP COLUMN IF EXISTS "maps_url",
  DROP COLUMN IF EXISTS "latitude",
  DROP COLUMN IF EXISTS "longitude",
  DROP COLUMN IF EXISTS "machine_code",
  DROP COLUMN IF EXISTS "machine_model",
  DROP COLUMN IF EXISTS "machine_channels",
  DROP COLUMN IF EXISTS "contact_name",
  DROP COLUMN IF EXISTS "contact_phone",
  DROP COLUMN IF EXISTS "restock_hours",
  DROP COLUMN IF EXISTS "sort_order",
  DROP COLUMN IF EXISTS "updated_at";
