BEGIN;
ALTER TABLE campaign_encounters
 ADD COLUMN archived_at timestamptz,
 ADD COLUMN archived_by text REFERENCES users(id) ON DELETE SET NULL,
 ADD CONSTRAINT campaign_encounters_archive_lifecycle_check CHECK (
  (archived_at IS NULL OR status IN ('setup', 'completed'))
  AND (archived_by IS NULL OR archived_at IS NOT NULL)
 );
CREATE INDEX campaign_encounters_unarchived_updated_idx
 ON campaign_encounters (campaign_id, updated_at DESC, id)
 WHERE archived_at IS NULL;
COMMIT;
