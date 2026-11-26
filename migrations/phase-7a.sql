BEGIN;
CREATE TABLE IF NOT EXISTS campaign_encounters (
 id uuid PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
 created_by text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 status text NOT NULL CONSTRAINT campaign_encounters_status_check CHECK (status IN ('setup','active','paused','completed')),
 version integer NOT NULL CONSTRAINT campaign_encounters_version_check CHECK (version >= 0),
 state jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS campaign_encounters_campaign_idx ON campaign_encounters(campaign_id,created_at);
CREATE TABLE IF NOT EXISTS campaign_encounter_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), encounter_id uuid NOT NULL REFERENCES campaign_encounters(id) ON DELETE CASCADE,
 version integer NOT NULL, actor_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 kind text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS campaign_encounter_events_version_idx ON campaign_encounter_events(encounter_id,version);
COMMIT;
