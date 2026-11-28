BEGIN;

CREATE TABLE adventure_chapters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 100),
  position integer NOT NULL CHECK (position >= 0),
  UNIQUE (campaign_id, id),
  UNIQUE (campaign_id, position)
);

CREATE TABLE adventure_regions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
  title text NOT NULL,
  source text NOT NULL CHECK (source IN ('custom','bellwater')),
  UNIQUE (campaign_id, id)
);

CREATE TABLE adventure_locations (
  region_id uuid NOT NULL REFERENCES adventure_regions(id) ON DELETE RESTRICT,
  key text NOT NULL,
  name text NOT NULL,
  description text NOT NULL,
  PRIMARY KEY (region_id, key)
);

CREATE TABLE adventure_connections (
  region_id uuid NOT NULL REFERENCES adventure_regions(id) ON DELETE RESTRICT,
  key text NOT NULL,
  origin text NOT NULL,
  destination text NOT NULL CHECK (destination <> origin),
  PRIMARY KEY (region_id, key),
  UNIQUE (region_id, origin, destination),
  FOREIGN KEY (region_id, origin) REFERENCES adventure_locations(region_id, key),
  FOREIGN KEY (region_id, destination) REFERENCES adventure_locations(region_id, key)
);

CREATE TABLE adventure_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
  region_id uuid NOT NULL,
  chapter_id uuid,
  title text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('structured','open-ended')),
  entry_scene text NOT NULL,
  UNIQUE (campaign_id, id),
  UNIQUE (id, region_id),
  FOREIGN KEY (campaign_id, region_id) REFERENCES adventure_regions(campaign_id, id),
  FOREIGN KEY (campaign_id, chapter_id) REFERENCES adventure_chapters(campaign_id, id)
);

CREATE TABLE adventure_scenes (
  definition_id uuid NOT NULL REFERENCES adventure_definitions(id) ON DELETE RESTRICT,
  region_id uuid NOT NULL,
  key text NOT NULL,
  location_key text NOT NULL,
  title text NOT NULL,
  narrative text NOT NULL,
  choices jsonb NOT NULL CHECK (jsonb_typeof(choices) = 'array'),
  PRIMARY KEY (definition_id, key),
  UNIQUE (definition_id, location_key),
  FOREIGN KEY (definition_id, region_id) REFERENCES adventure_definitions(id, region_id),
  FOREIGN KEY (region_id, location_key) REFERENCES adventure_locations(region_id, key)
);

ALTER TABLE adventure_definitions ADD CONSTRAINT adventure_definition_entry_fk
  FOREIGN KEY (id, entry_scene) REFERENCES adventure_scenes(definition_id, key) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE adventure_objectives (
  definition_id uuid NOT NULL REFERENCES adventure_definitions(id) ON DELETE RESTRICT,
  key text NOT NULL,
  title text NOT NULL,
  required boolean NOT NULL,
  PRIMARY KEY (definition_id, key)
);

CREATE TABLE adventure_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
  definition_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','completed','ended')),
  seed text NOT NULL,
  UNIQUE (campaign_id, id),
  UNIQUE (id, definition_id),
  FOREIGN KEY (campaign_id, definition_id) REFERENCES adventure_definitions(campaign_id, id)
);

CREATE UNIQUE INDEX adventure_one_running_per_campaign ON adventure_runs(campaign_id) WHERE status='running';

CREATE TABLE adventure_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES adventure_runs(id) ON DELETE RESTRICT,
  definition_id uuid NOT NULL,
  scene_key text NOT NULL,
  ordinal integer NOT NULL CHECK (ordinal > 0),
  UNIQUE (run_id, id),
  UNIQUE (run_id, ordinal),
  FOREIGN KEY (run_id, definition_id) REFERENCES adventure_runs(id, definition_id),
  FOREIGN KEY (definition_id, scene_key) REFERENCES adventure_scenes(definition_id, key)
);

CREATE TABLE campaign_progress (
  campaign_id uuid PRIMARY KEY REFERENCES campaigns(id) ON DELETE RESTRICT,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  start_disposition text CHECK (start_disposition IN ('prior-play','pre-game')),
  run_id uuid,
  visit_id uuid,
  CHECK ((run_id IS NULL) = (visit_id IS NULL)),
  FOREIGN KEY (campaign_id, run_id) REFERENCES adventure_runs(campaign_id,id),
  FOREIGN KEY (run_id, visit_id) REFERENCES adventure_visits(run_id,id)
);

CREATE TABLE adventure_objective_progress (
  run_id uuid NOT NULL REFERENCES adventure_runs(id) ON DELETE RESTRICT,
  definition_id uuid NOT NULL,
  objective_key text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','completed','failed')),
  PRIMARY KEY (run_id,objective_key),
  FOREIGN KEY (run_id,definition_id) REFERENCES adventure_runs(id,definition_id),
  FOREIGN KEY (definition_id,objective_key) REFERENCES adventure_objectives(definition_id,key)
);

ALTER TABLE campaign_members ADD CONSTRAINT adventure_members_scope_unique UNIQUE (campaign_id,id);
ALTER TABLE campaign_characters ADD CONSTRAINT adventure_trainers_scope_unique UNIQUE (member_id,id);

CREATE TABLE adventure_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL,
  run_id uuid NOT NULL,
  visit_id uuid NOT NULL,
  member_id uuid NOT NULL REFERENCES campaign_members(id) ON DELETE RESTRICT,
  trainer_id uuid NOT NULL REFERENCES campaign_characters(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('choice','travel','skill','text')),
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','cancelled')),
  outcome jsonb,
  FOREIGN KEY (campaign_id,run_id) REFERENCES adventure_runs(campaign_id,id),
  FOREIGN KEY (run_id,visit_id) REFERENCES adventure_visits(run_id,id),
  FOREIGN KEY (campaign_id,member_id) REFERENCES campaign_members(campaign_id,id),
  FOREIGN KEY (member_id,trainer_id) REFERENCES campaign_characters(member_id,id)
);
CREATE INDEX adventure_requests_visit_idx ON adventure_requests(visit_id,status);
CREATE UNIQUE INDEX adventure_one_choice_per_visit_idx
  ON adventure_requests(visit_id,member_id,(payload->>'choiceId'))
  WHERE kind IN ('choice','skill') AND status IN ('pending','accepted');
CREATE UNIQUE INDEX adventure_one_travel_request_idx
  ON adventure_requests(visit_id,member_id,(payload->>'connectionId'))
  WHERE kind='travel' AND status='pending';

CREATE TABLE adventure_events (
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
  revision integer NOT NULL CHECK (revision > 0),
  ordinal integer NOT NULL DEFAULT 0 CHECK (ordinal >= 0),
  actor_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  kind text NOT NULL,
  detail jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign_id,revision,ordinal)
);

CREATE TABLE adventure_receipts (
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
  actor_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  command_id uuid NOT NULL,
  fingerprint text NOT NULL,
  result jsonb NOT NULL,
  PRIMARY KEY (campaign_id,actor_id,command_id)
);

-- Links are read-only in Checkpoint B. Creation and outcome settlement belong to RF.3F.
ALTER TABLE campaign_encounters ADD CONSTRAINT campaign_encounters_scope_unique UNIQUE (campaign_id,id);
CREATE TABLE adventure_encounter_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
  run_id uuid NOT NULL,
  visit_id uuid NOT NULL,
  encounter_id uuid UNIQUE,
  status text NOT NULL CHECK (status IN ('discovered','linked','settled','declined')),
  CHECK (status <> 'linked' OR encounter_id IS NOT NULL),
  FOREIGN KEY (campaign_id,run_id) REFERENCES adventure_runs(campaign_id,id),
  FOREIGN KEY (run_id,visit_id) REFERENCES adventure_visits(run_id,id),
  FOREIGN KEY (campaign_id,encounter_id) REFERENCES campaign_encounters(campaign_id,id)
);
CREATE UNIQUE INDEX adventure_current_encounter_idx ON adventure_encounter_links(visit_id)
  WHERE status IN ('discovered','linked');

COMMIT;
