BEGIN;
CREATE TABLE IF NOT EXISTS campaign_encounter_history (
 id uuid PRIMARY KEY,
 campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
 recorded_by text REFERENCES users(id) ON DELETE SET NULL,
 summary jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS campaign_encounter_history_campaign_idx ON campaign_encounter_history(campaign_id,created_at);
COMMIT;
