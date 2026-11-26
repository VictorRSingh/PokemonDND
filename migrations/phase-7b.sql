BEGIN;
ALTER TABLE campaign_encounter_events ADD COLUMN IF NOT EXISTS details jsonb;
COMMIT;
