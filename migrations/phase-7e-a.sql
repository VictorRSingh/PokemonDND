BEGIN;
ALTER TABLE campaign_encounters ADD COLUMN IF NOT EXISTS lobby jsonb;
COMMIT;
