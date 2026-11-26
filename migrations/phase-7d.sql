BEGIN;
ALTER TABLE campaign_encounter_history ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'legacy';
-- Older completed encounters have no authoritative final-round metadata; leave legacy records unchanged.
COMMIT;
