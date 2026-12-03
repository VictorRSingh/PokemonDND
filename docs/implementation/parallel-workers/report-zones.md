# Zones worker report

Branch: `feat/move-zones`  
Base: `9dbcfba`  
Status: no move IDs completed; all assigned IDs remain pending.

## Completed and pending IDs

Completed: none.

Pending: `defog`, `diamond-storm`, `electric-terrain`, `grassy-terrain`, `gravity`, `hail`, `ion-deluge`, `magic-room`, `magma-storm`, `misty-terrain`, `psychic-terrain`, `rototiller`, `sandstorm`, `sludge-bomb`, `smokescreen`, `wonder-room`.

No assigned move was registered because the current engine has no general persistent-zone scheduler. Registering these through the existing whole-field weather/terrain or one-shot area paths would omit source-defined geometry, entry/tick identity, concentration ownership, or recurring saves and damage.

## Shared contracts and integration dependencies

- Existing environment contract: `Environment`, `setEnvironment`, `environmentAt`, `environmentMultiplier`, `environmentStatusImmune`, and `tickEnvironment` in `src/engine/core/environment.ts`; attached as `EncounterState.environment` in `src/engine/core/types.ts` and consumed at turn end in `src/engine/core/battle.ts`.
- Existing concentration contract: `concentration`, `stopConcentration`, and `normalizeConcentration` in `src/engine/core/concentration.ts`. A zone scheduler must clean up when its caster loses concentration, faints, is recalled, becomes incapacitated, or the encounter ends.
- Existing movement contract: grid movement is resolved by `moveWithOpportunity`/`reconcileMovement` through `src/engine/core/battle.ts` and `src/engine/core/tactical-prototype.ts`. Zone entry triggers need to run after each accepted movement step, with a serializable per-zone/per-combatant/per-turn trigger identity.
- Existing damage and save contracts live in `src/engine/core/moves/mechanics/`, `src/engine/core/d20.ts`, and `src/engine/core/move-power.ts`; recurring zone resolution must use these for deterministic rolls, type/defense adjustments, concentration checks, and event evidence.
- `feat/move-states` owns grounded/untargetable predicates. `feat/move-types` owns effective typing/ability queries. `electric-terrain`, `grassy-terrain`, `misty-terrain`, `psychic-terrain`, `gravity`, `ion-deluge`, and `rototiller` require those shared contracts; this worker must not add competing grounding or effective-type stores.
- `wonder-room` requires all save calculations to use a shared remapping contract. The current save resolvers are not centralized enough to safely change only one resolver.

## Source review and rulings

Reviewed normalized records and raw handbook descriptions for Diamond Storm, Hail, Sandstorm, Sludge Bomb, Defog, Smokescreen, and Magma Storm. Their records specify point-centered or line-shaped persistent regions; Hail and Sandstorm deal `ceil(user level / 2)` damage on first entry per turn and at turn start inside, with source-type exclusions. Sludge Bomb creates a short-lived poison zone after a hit. Defog ends active area effects. No unresolved source ruling was needed for these inspected records. Remaining IDs still require full source review before implementation.

## Verification

- `git status --short --branch`: clean at start, branch `feat/move-zones`.
- `node scripts/inspect-normalized-pending-moves.cjs --summary`: PASS (179 snapshot records, 177 currently pending, source hashes validated).
- No implementation tests were run because this checkpoint contains no runtime behavior change.

## Manual acceptance and next integration

After the persistent-zone record and scheduler are integrated, verify point/line geometry at range boundaries, overlapping zones, first-entry-per-turn deduplication, turn-start ticks, successful and failed saves, damage/healing/damage reduction, deterministic replay, expiration, caster concentration cleanup, recall/faint cleanup, movement with opportunity reactions, and serialization/reload. Then implement only this worker's assigned IDs and re-run the worker regression gates.

Commit: pending (report-only checkpoint is not a verified implementation commit).
