-- Additive quest dependency support for immutable authored definitions.
ALTER TABLE adventure_objectives
  ADD COLUMN depends_on text[] NOT NULL DEFAULT '{}'::text[];

ALTER TABLE adventure_objectives
  ADD CONSTRAINT adventure_objectives_dependencies_check
  CHECK (array_position(depends_on, key) IS NULL);
