BEGIN;

ALTER TABLE campaign_characters ADD COLUMN skill_profile jsonb;
ALTER TABLE campaign_characters ADD CONSTRAINT campaign_characters_skill_profile_check
  CHECK (skill_profile IS NULL OR jsonb_typeof(skill_profile) = 'object');

COMMIT;
