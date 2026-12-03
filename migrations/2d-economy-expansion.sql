BEGIN;
ALTER TABLE campaign_capture_bags ADD COLUMN IF NOT EXISTS superpotion integer NOT NULL DEFAULT 0 CHECK(superpotion BETWEEN 0 AND 9999), ADD COLUMN IF NOT EXISTS hyperpotion integer NOT NULL DEFAULT 0 CHECK(hyperpotion BETWEEN 0 AND 9999);
CREATE TABLE IF NOT EXISTS campaign_battle_money (encounter_id uuid PRIMARY KEY REFERENCES campaign_encounters(id) ON DELETE CASCADE,trainer_id uuid NOT NULL REFERENCES campaign_characters(id) ON DELETE CASCADE,amount integer NOT NULL CHECK(amount>0),created_at timestamptz NOT NULL DEFAULT now());
COMMIT;
