BEGIN;

CREATE UNIQUE INDEX campaign_pokemon_scope_unique ON campaign_pokemon(character_id, id);

CREATE TABLE adventure_world_presence (
  campaign_id uuid NOT NULL,
  run_id uuid NOT NULL,
  visit_id uuid NOT NULL,
  member_id uuid NOT NULL,
  trainer_id uuid NOT NULL,
  pokemon_id uuid NOT NULL,
  area text NOT NULL CHECK (area IN ('landing','causeway','tower','clinic','market')),
  x integer NOT NULL CHECK (x BETWEEN 0 AND 27),
  y integer NOT NULL CHECK (y BETWEEN 0 AND 17),
  sequence integer NOT NULL DEFAULT 0 CHECK (sequence >= 0),
  moved_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (visit_id, member_id),
  FOREIGN KEY (campaign_id, run_id) REFERENCES adventure_runs(campaign_id, id) ON DELETE CASCADE,
  FOREIGN KEY (run_id, visit_id) REFERENCES adventure_visits(run_id, id) ON DELETE CASCADE,
  FOREIGN KEY (campaign_id, member_id) REFERENCES campaign_members(campaign_id, id) ON DELETE CASCADE,
  FOREIGN KEY (member_id, trainer_id) REFERENCES campaign_characters(member_id, id) ON DELETE CASCADE,
  FOREIGN KEY (trainer_id, pokemon_id) REFERENCES campaign_pokemon(character_id, id) ON DELETE CASCADE
);

CREATE INDEX adventure_world_presence_expiry_idx ON adventure_world_presence(visit_id, seen_at);

COMMIT;
