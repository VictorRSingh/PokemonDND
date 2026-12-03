BEGIN;
-- Inventory is campaign-local; a row is also the permanent starter-kit receipt.
CREATE TABLE IF NOT EXISTS campaign_capture_bags (
 trainer_id uuid PRIMARY KEY REFERENCES campaign_characters(id) ON DELETE CASCADE,
 pokeball integer NOT NULL DEFAULT 0 CHECK(pokeball BETWEEN 0 AND 9999),
 greatball integer NOT NULL DEFAULT 0 CHECK(greatball BETWEEN 0 AND 9999),
 ultraball integer NOT NULL DEFAULT 0 CHECK(ultraball BETWEEN 0 AND 9999),
 hyperball integer NOT NULL DEFAULT 0 CHECK(hyperball BETWEEN 0 AND 9999),
 created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
