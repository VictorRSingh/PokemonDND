BEGIN;

-- Keep the existing primary keys and derive scope from the existing ownership chains.
ALTER TABLE campaign_characters ADD COLUMN campaign_id uuid;
UPDATE campaign_characters t SET campaign_id=m.campaign_id FROM campaign_members m WHERE m.id=t.member_id;
ALTER TABLE campaign_characters ALTER COLUMN campaign_id SET NOT NULL;
ALTER TABLE campaign_characters ADD UNIQUE (campaign_id,id);
ALTER TABLE campaign_characters ADD FOREIGN KEY (campaign_id,member_id) REFERENCES campaign_members(campaign_id,id);

ALTER TABLE campaign_pokemon ADD COLUMN campaign_id uuid;
UPDATE campaign_pokemon p SET campaign_id=t.campaign_id FROM campaign_characters t WHERE t.id=p.character_id;
ALTER TABLE campaign_pokemon ALTER COLUMN campaign_id SET NOT NULL;
ALTER TABLE campaign_pokemon ADD UNIQUE (campaign_id,id), ADD UNIQUE (campaign_id,character_id,id);
ALTER TABLE campaign_pokemon ADD FOREIGN KEY (campaign_id,character_id) REFERENCES campaign_characters(campaign_id,id);

-- Compatibility with existing insert paths, including imports and pre-enrollment fixtures.
-- Supplied scope is never overwritten, so mismatches fail the scoped foreign keys.
CREATE FUNCTION rf4_fill_trainer_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.campaign_id IS NULL THEN
    SELECT campaign_id INTO NEW.campaign_id FROM campaign_members WHERE id=NEW.member_id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER rf4_trainer_scope BEFORE INSERT ON campaign_characters
FOR EACH ROW EXECUTE FUNCTION rf4_fill_trainer_scope();

CREATE FUNCTION rf4_fill_pokemon_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.campaign_id IS NULL THEN
    SELECT campaign_id INTO NEW.campaign_id FROM campaign_characters WHERE id=NEW.character_id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER rf4_pokemon_scope BEFORE INSERT ON campaign_pokemon
FOR EACH ROW EXECUTE FUNCTION rf4_fill_pokemon_scope();

CREATE TABLE campaign_progression_policies (
  campaign_id uuid NOT NULL REFERENCES campaigns(id),
  revision integer NOT NULL CHECK (revision > 0),
  contract_version smallint NOT NULL CHECK (contract_version = 1),
  settings jsonb NOT NULL CHECK (jsonb_typeof(settings) = 'object'),
  created_by text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (campaign_id,revision)
);

CREATE TABLE campaign_travelling_rosters (
  campaign_id uuid NOT NULL,
  trainer_id uuid NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  PRIMARY KEY (campaign_id,trainer_id),
  FOREIGN KEY (campaign_id,trainer_id) REFERENCES campaign_characters(campaign_id,id)
);

CREATE TABLE campaign_team_slots (
  campaign_id uuid NOT NULL,
  trainer_id uuid NOT NULL,
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 6),
  pokemon_id uuid NOT NULL,
  PRIMARY KEY (campaign_id,trainer_id,slot),
  UNIQUE (campaign_id,pokemon_id),
  FOREIGN KEY (campaign_id,trainer_id) REFERENCES campaign_travelling_rosters(campaign_id,trainer_id),
  FOREIGN KEY (campaign_id,trainer_id,pokemon_id) REFERENCES campaign_pokemon(campaign_id,character_id,id)
);

CREATE TABLE campaign_starter_claims (
  campaign_id uuid NOT NULL,
  trainer_id uuid NOT NULL,
  pokemon_id uuid NOT NULL,
  policy_revision integer NOT NULL,
  PRIMARY KEY (campaign_id,trainer_id),
  FOREIGN KEY (campaign_id,trainer_id) REFERENCES campaign_characters(campaign_id,id),
  FOREIGN KEY (campaign_id,pokemon_id) REFERENCES campaign_pokemon(campaign_id,id),
  FOREIGN KEY (campaign_id,policy_revision) REFERENCES campaign_progression_policies(campaign_id,revision)
);

CREATE TABLE campaign_import_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL,
  member_id uuid NOT NULL,
  source_id uuid REFERENCES characters(id) ON DELETE SET NULL,
  status text NOT NULL CHECK (status IN ('pending','accepted','declined','withdrawn')),
  source_digest text NOT NULL,
  character_name text NOT NULL,
  collection_count integer NOT NULL CHECK (collection_count >= 0),
  policy_revision integer NOT NULL,
  resolved_by text REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (campaign_id,member_id) REFERENCES campaign_members(campaign_id,id),
  FOREIGN KEY (campaign_id,policy_revision) REFERENCES campaign_progression_policies(campaign_id,revision)
);
CREATE UNIQUE INDEX rf4_one_pending_import ON campaign_import_requests(campaign_id,member_id)
WHERE status='pending';

CREATE TABLE encounter_progression_contexts (
  campaign_id uuid NOT NULL,
  encounter_id uuid NOT NULL,
  policy_revision integer,
  launch_version integer CHECK (launch_version > 0),
  CHECK ((policy_revision IS NULL) = (launch_version IS NULL)),
  PRIMARY KEY (campaign_id,encounter_id),
  FOREIGN KEY (campaign_id,encounter_id) REFERENCES campaign_encounters(campaign_id,id),
  FOREIGN KEY (campaign_id,policy_revision) REFERENCES campaign_progression_policies(campaign_id,revision)
);
CREATE TABLE encounter_progression_roster (
  campaign_id uuid NOT NULL,
  encounter_id uuid NOT NULL,
  pokemon_id uuid NOT NULL,
  trainer_id uuid NOT NULL,
  member_id uuid NOT NULL,
  roster_revision integer NOT NULL CHECK (roster_revision >= 0),
  asset_revision integer NOT NULL CHECK (asset_revision >= 0),
  first_entry_version integer CHECK (first_entry_version > 0),
  reserved boolean NOT NULL DEFAULT false,
  PRIMARY KEY (campaign_id,encounter_id,pokemon_id),
  FOREIGN KEY (campaign_id,encounter_id) REFERENCES encounter_progression_contexts(campaign_id,encounter_id),
  FOREIGN KEY (campaign_id,trainer_id) REFERENCES campaign_characters(campaign_id,id),
  FOREIGN KEY (member_id,trainer_id) REFERENCES campaign_characters(member_id,id),
  FOREIGN KEY (campaign_id,pokemon_id) REFERENCES campaign_pokemon(campaign_id,id)
);
CREATE UNIQUE INDEX rf4_live_pokemon_reservation ON encounter_progression_roster(campaign_id,pokemon_id) WHERE reserved;

CREATE TABLE campaign_pokemon_progression (
  campaign_id uuid NOT NULL,
  pokemon_id uuid NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  anchor_level integer NOT NULL CHECK (anchor_level BETWEEN 1 AND 20),
  historical_xp bigint CHECK (historical_xp >= 0),
  earned_xp bigint NOT NULL DEFAULT 0 CHECK (earned_xp >= 0),
  table_version text NOT NULL,
  PRIMARY KEY (campaign_id,pokemon_id),
  FOREIGN KEY (campaign_id,pokemon_id) REFERENCES campaign_pokemon(campaign_id,id)
);
CREATE TABLE campaign_trainer_progression (
  campaign_id uuid NOT NULL,
  trainer_id uuid NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  anchor_level integer NOT NULL CHECK (anchor_level BETWEEN 1 AND 20),
  historical_xp bigint CHECK (historical_xp >= 0),
  earned_xp bigint NOT NULL DEFAULT 0 CHECK (earned_xp >= 0),
  table_version text NOT NULL,
  PRIMARY KEY (campaign_id,trainer_id),
  FOREIGN KEY (campaign_id,trainer_id) REFERENCES campaign_characters(campaign_id,id)
);
CREATE TABLE campaign_advancement_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL,
  trainer_id uuid NOT NULL,
  pokemon_id uuid,
  kind text NOT NULL CHECK (kind IN ('evolution','move','trainer-skill')),
  trigger_level integer NOT NULL CHECK (trigger_level BETWEEN 1 AND 20),
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','superseded')),
  options jsonb NOT NULL CHECK (jsonb_typeof(options) = 'array'),
  details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object'),
  table_version text NOT NULL,
  UNIQUE NULLS NOT DISTINCT (campaign_id,trainer_id,pokemon_id,kind,trigger_level),
  FOREIGN KEY (campaign_id,trainer_id) REFERENCES campaign_characters(campaign_id,id),
  FOREIGN KEY (campaign_id,pokemon_id) REFERENCES campaign_pokemon(campaign_id,id),
  CHECK ((pokemon_id IS NULL) = (kind='trainer-skill'))
);

ALTER TABLE adventure_definitions ADD COLUMN reward_spec jsonb CHECK (jsonb_typeof(reward_spec)='object');
ALTER TABLE adventure_runs ADD COLUMN reward_policy_revision integer;
ALTER TABLE adventure_runs ADD FOREIGN KEY (campaign_id,reward_policy_revision)
  REFERENCES campaign_progression_policies(campaign_id,revision);

CREATE TABLE progression_reward_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL,
  encounter_id uuid,
  run_id uuid,
  source_kind text NOT NULL CHECK (source_kind IN ('battle','check','objective','milestone')),
  source_key text NOT NULL,
  policy_revision integer NOT NULL,
  status text NOT NULL CHECK (status IN ('applied','ineligible','rules-unavailable')),
  evidence jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id,id),
  CHECK ((source_kind='battle' AND encounter_id IS NOT NULL AND run_id IS NULL) OR
         (source_kind<>'battle' AND encounter_id IS NULL AND run_id IS NOT NULL)),
  FOREIGN KEY (campaign_id,encounter_id) REFERENCES campaign_encounters(campaign_id,id),
  FOREIGN KEY (campaign_id,run_id) REFERENCES adventure_runs(campaign_id,id),
  FOREIGN KEY (campaign_id,policy_revision) REFERENCES campaign_progression_policies(campaign_id,revision)
);
CREATE UNIQUE INDEX rf4_battle_reward_source ON progression_reward_batches(campaign_id,encounter_id)
WHERE source_kind='battle';
CREATE UNIQUE INDEX rf4_adventure_reward_source ON progression_reward_batches(campaign_id,run_id,source_kind,source_key)
WHERE source_kind<>'battle';

CREATE TABLE progression_reward_lines (
  campaign_id uuid NOT NULL,
  batch_id uuid NOT NULL,
  trainer_id uuid,
  pokemon_id uuid,
  allocation text NOT NULL CHECK (allocation IN ('participant','reserve','trainer')),
  xp integer CHECK (xp >= 0),
  level_before integer CHECK (level_before BETWEEN 1 AND 20),
  level_after integer CHECK (level_after BETWEEN 1 AND 20),
  UNIQUE NULLS NOT DISTINCT (batch_id,trainer_id,pokemon_id),
  CHECK ((pokemon_id IS NULL) = (allocation='trainer')),
  CHECK ((level_before IS NULL) = (level_after IS NULL)),
  FOREIGN KEY (campaign_id,batch_id) REFERENCES progression_reward_batches(campaign_id,id),
  FOREIGN KEY (campaign_id,trainer_id) REFERENCES campaign_characters(campaign_id,id),
  FOREIGN KEY (campaign_id,pokemon_id) REFERENCES campaign_pokemon(campaign_id,id),
  CHECK (trainer_id IS NOT NULL)
);
CREATE TABLE progression_reward_claims (
  campaign_id uuid NOT NULL,
  definition_id uuid NOT NULL,
  source_kind text NOT NULL CHECK (source_kind IN ('check','objective','milestone')),
  source_key text NOT NULL,
  trainer_id uuid NOT NULL,
  PRIMARY KEY (campaign_id,definition_id,source_kind,source_key,trainer_id),
  FOREIGN KEY (campaign_id,definition_id) REFERENCES adventure_definitions(campaign_id,id),
  FOREIGN KEY (campaign_id,trainer_id) REFERENCES campaign_characters(campaign_id,id)
);

COMMIT;
