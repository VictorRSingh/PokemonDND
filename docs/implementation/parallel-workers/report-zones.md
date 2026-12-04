# Zones worker report

Branch: `feat/move-zones`
Base: `9dbcfba`
Checkpoint: persistent-zone engine plus five assigned moves.

## Completed IDs

- `hail`: point-centered 50 ft radius, five-round concentration; first entry on a combatant's turn and turn-start ticks deal `ceil(level / 2)` Ice damage, excluding Ice types.
- `sandstorm`: point-centered 50 ft radius, five-round concentration; same tick timing and damage scaling, excluding Rock, Ground, and Steel types.
- `diamond-storm`: point-centered 30 ft radius, three-round concentration; level-scaled Rock dice at turn start/first entry and activation d4 grants +2 AC on 3–4.
- `magma-storm`: point-centered 20 ft radius, ten-round concentration; level-scaled Fire dice plus selected Move bonus, recurring CON save for half damage.
- `defog`: ends area zones intersecting its 50 ft radius, clears intersecting poison clouds and releases their concentration owners.

## Pending IDs

`electric-terrain`, `grassy-terrain`, `gravity`, `ion-deluge`, `magic-room`, `misty-terrain`, `psychic-terrain`, `rototiller`, `sludge-bomb`, `smokescreen`, `wonder-room`.

Terrain moves and Rototiller depend on the states worker's grounded predicate and the types worker's effective typing. Gravity needs the states worker's grounding contract. Ion Deluge needs the types worker's effective damage-type contract. Wonder Room must remap every save resolver and is deferred until a shared save-remapping boundary is agreed. Sludge Bomb can now use the zone scheduler but still needs hit-only creation and recurring poison saves. Smokescreen needs line geometry, blinded-state support, repeat saves, and ranged attack wall-crossing checks. Magic Room needs a temporary held-item suppression contract.

## Shared contracts and paths

- `PersistentZone`, `createZone`, `activeZones`, `zoneContains`, `markZoneTrigger`, `clearZonesInRadius`, and `triggerZones`: `src/engine/core/persistent-zones.ts`.
- Serializable zone state: `EncounterState.zones` in `src/engine/core/types.ts`; V2 state propagation in `src/engine/core/v2/turns.ts`.
- Concentration registration/cleanup: zone move kinds in `src/engine/core/concentration.ts`; concentration normalization removes expired/interrupted zone records.
- Accepted movement entry hooks and turn-start ticks: `src/engine/core/battle.ts`.
- Move configuration and execution: `src/engine/core/support-moves.ts` and `src/engine/core/moves/resolve-support.ts`.
- `environmentEvents` records recurring damage/save evidence; native species typing and existing defensive damage adjustment are used. No duplicate effective-type or grounding store was introduced.

## Verification

- `node tests/persistent-zones.test.cjs`: PASS (record creation, geometry, trigger identity, expiry, concentration cleanup, refresh and clear).
- `node tests/move-zones-weather.test.cjs`: PASS (Hail, Sandstorm, entry and turn-start ticks, Defog, PP, exclusions, V2 replay).
- `node tests/move-diamond-storm.test.cjs`: PASS (all four dice tiers, AC rider and V2 replay).
- `node tests/move-magma-storm.test.cjs`: PASS (all four dice tiers, Move bonus, CON success/failure, half damage and V2 replay).
- `node tests/move-coverage.test.cjs --audit`: PASS, 501 executable / 673, 172 pending.
- `node scripts/test-move-automation.cjs`: PASS, 64/64 move automation checks; 1,940/1,940 smoke scenarios.
- `node scripts/test-engine.mjs`: PASS, 14/14 suites.
- `node tests/rf2b-v2-combat.test.cjs`: PASS.
- `node scripts/test-phase-7a.cjs`: PASS, 21 assertions.
- `npx.cmd --no-install tsc --noEmit --incremental false`: PASS at the current implementation checkpoint.
- Expanded deterministic parity: PASS, all 5,817 baseline cases matched; 60 additional cases across five new moves.
- `node scripts/inspect-normalized-pending-moves.cjs --summary` and `node scripts/audit-move-capabilities.cjs --check`: PASS.
- `git diff --check`: PASS on the staged implementation commit.

## Manual acceptance

In the sandbox, cast each zone at the maximum legal range; check boundary squares, movement entry once per turn, turn-start damage, overlap/refresh behavior, expiration, concentration cancellation, and Defog inside versus outside its radius. Confirm physical dice prompts for Diamond Storm's d4, Magma Storm's saves and damage, and replay the same commands after serializing the V2 snapshot. Authenticated browser/database acceptance was not performed.

## Next steps

1. Continue with Sludge Bomb using hit-only creation and save/status ticks, then Smokescreen line geometry and blindness.
2. Implement Magic Room with temporary held-item suppression; preserve item ownership and restore effects on expiry.
3. Leave the listed types/states-dependent moves pending until the states/types branches provide their contracts. Implement Wonder Room only after save remapping is shared across all resolvers.

Implementation commit: `711eec2` (`feat(moves): add persistent zone capability`).
