# Zones worker report

Branch: `feat/move-zones`
Base: `9dbcfba`
Checkpoint: Curse, Sludge Bomb, Electric Terrain, Misty Terrain, Psychic Terrain and Rototiller implemented and focused-gate verified; 6 of 26 assigned IDs are executable.
Latest implementation commit: `356c38f` (`feat(moves): implement psychic terrain and rototiller`). Overall automated count: 526/673 (78.2%); 147 pending.

## Completed IDs

- `hail`: point-centered 50 ft radius, five-round concentration; first entry on a combatant's turn and turn-start ticks deal `ceil(level / 2)` Ice damage, excluding Ice types.
- `sandstorm`: point-centered 50 ft radius, five-round concentration; same tick timing and damage scaling, excluding Rock, Ground, and Steel types.
- `diamond-storm`: point-centered 30 ft radius, three-round concentration; level-scaled Rock dice at turn start/first entry and activation d4 grants +2 AC on 3–4.
- `magma-storm`: point-centered 20 ft radius, ten-round concentration; level-scaled Fire dice plus selected Move bonus, recurring CON save for half damage.
- `defog`: ends area zones intersecting its 50 ft radius, clears intersecting poison clouds and releases their concentration owners.
- `curse`: non-Ghost users gain STR/CON +2 and DEX -4 while concentrating; Ghost users target a creature for a WIS save, take the initial damage on a failed save, then deal level-scaled Ghost damage at the cursed creature's turn end while concentration holds.
- `sludge-bomb`: direct ranged poison attack with four level damage tiers; on hit, creates a target-centered 5 ft radius non-concentration zone through the caster's next turn. The first entry or start of a creature's turn in the zone forces a CON save against Move DC or poison.
- `electric-terrain`: self-centered 40 ft, three-round non-concentration zone. Grounded creatures cannot be asleep; sleeping grounded creatures in range wake on placement. Grounded users inside double the MOVE modifier portion of Electric move damage. The shared grounding predicate now accounts for effective Levitate, Magnet Rise, elevation, Flying typing and explicit grounding effects.
- `misty-terrain`: self-centered 60 ft, three-round non-concentration zone. Grounded creatures inside cannot receive new status conditions; airborne/Levitate creatures and creatures outside the radius are unaffected.
- `psychic-terrain`: self-centered 40 ft, three-round non-concentration zone. Beginning after the caster's turn, grounded creatures inside cannot use bonus-action moves. Authoritative validation and battle selection/AI target lists enforce the restriction.
- `rototiller`: self-centered 50 ft, three-round non-concentration zone. Grass-type users making Grass moves inside double their STAB contribution. The existing effective typing contract determines the user's Grass type.

## Pending IDs

`grassy-terrain`, `gravity`, `ion-deluge`, `magic-room`, `smokescreen`, `wonder-room`, `leech-seed`, `double-team`, `substitute`, `nightmare`, `signal-beam`, `roar-of-time`, `dragon-ascent`, `dragon-hammer`, `heart-swap`, `power-split`, `power-swap`, `psych-up`, `topsy-turvy`, `belly-drum`.

Smokescreen remains pending because the engine has no oriented-wall geometry and cross-wall ranged-attack test.

Terrain zones now use `isGrounded` from `src/engine/core/grounding.ts` and the effective ability/type helpers. `environmentStatusImmune`, `terrainMovePowerMultiplier`, `terrainStabMultiplier`, and `terrainPreventsBonusAction` in `src/engine/core/environment.ts` expose the status, damage and action contracts. `resolve-direct.ts` and `resolve-area.ts` apply MOVE/STAB bonuses; `battle.ts`, `support-moves.ts`, `combat-ai.ts` and `BattleArena.tsx` enforce Psychic Terrain. Grassy Terrain source says all creatures in range heal 1d4 at end of turn; the adjacent grounded-definition sentence defines the terrain damage bonus qualifier, not the healing scope. Implement healing for all active Pokémon in the area and apply its Grass MOVE bonus only to grounded Grass-type users. Gravity needs the grounding contract and Ion Deluge the effective damage-type contract. Wonder Room needs a shared boundary that remaps every save resolver. Magic Room needs temporary held-item suppression. Curse uses the normalized handbook page 50 reconciliation because its raw JSON entry is corrupted. The normalized source does not identify the initial self-damage type or confirm whether higher-level dice apply to both damage rolls; implementation applies the move tier to both and treats the unspecified initial damage as untyped. Record this ruling for coordinator review. Leech Seed transfer, Substitute interception, decoys, stat transfers, and remaining direct attacks still need their listed family mechanics.

## Shared contracts and paths

- `PersistentZone`, `createZone`, `activeZones`, `zoneContains`, `markZoneTrigger`, `clearZonesInRadius`, and `triggerZones`: `src/engine/core/persistent-zones.ts`.
- Serializable zone state: `EncounterState.zones` in `src/engine/core/types.ts`; V2 state propagation in `src/engine/core/v2/turns.ts`.
- Concentration registration/cleanup: zone move kinds in `src/engine/core/concentration.ts`; concentration normalization removes expired/interrupted zone records.
- Accepted movement entry hooks and turn-start ticks: `src/engine/core/battle.ts`.
- Move configuration and execution: `src/engine/core/support-moves.ts` and `src/engine/core/moves/resolve-support.ts`.
- `environmentEvents` records recurring damage/save evidence; native species typing and existing defensive damage adjustment are used. No duplicate effective-type or grounding store was introduced.

## Verification

- `node scripts/check-worker-batch.cjs zones tests/persistent-zones.test.cjs`: PASS (worker scope, compiler, coverage/capability audits, focused zones test, TypeScript and diff check). No newly executable IDs at this checkpoint.
- `node scripts/check-worker-batch.cjs zones tests/move-curse.test.cjs`: PASS (compiler, coverage/capability audits, source-hash/scope validation, both Curse branches, levels 1/5/10/17, save success/failure, PP, turn-end ticking, concentration cleanup, deterministic replay, TypeScript and diff check). Implementation commit: `f536ab2`.
- `node scripts/check-worker-batch.cjs zones tests/move-sludge-bomb.test.cjs`: PASS (compiler, coverage/capability audits, source-hash/scope validation, hit/miss placement, target-centered radius, PP, CON pass/fail, turn-start and first-entry deduplication, expiry, V2 replay, TypeScript and diff check). Implementation commit: `f2a5822`.
- `node scripts/check-worker-batch.cjs zones tests/move-terrain-zones.test.cjs`: PASS (compiler, coverage/capability audits, normalized integrity/scope validation, Electric and Misty radius/boundary, grounded/Levitate/ability-suppression behavior, sleep recovery, new status prevention, MOVE bonus, expiry, deterministic V2 replay, TypeScript and diff check). Implementation commit: `0a50839`.
- `node scripts/check-worker-batch.cjs zones tests/move-psychic-terrain-rototiller.test.cjs`: PASS (compiler, coverage/capability audits, normalized integrity/scope validation, delayed Psychic Terrain onset, grounded bonus-action denial in engine/selection/AI, radius/expiry/Levitate, Rototiller Grass STAB damage, deterministic V2 replay, TypeScript and diff check). Implementation commit: `356c38f`.
- `node tests/persistent-zones.test.cjs`: PASS.
- `node tests/move-zones-weather.test.cjs`: PASS.
- `npx.cmd --no-install tsc --noEmit --incremental false`: PASS.
- `git diff --check`: PASS.

- `node tests/persistent-zones.test.cjs`: PASS (record creation, geometry, trigger identity, expiry, concentration cleanup, refresh and clear).
- `node tests/move-zones-weather.test.cjs`: PASS (Hail, Sandstorm, entry and turn-start ticks, Defog, PP, exclusions, V2 replay).
- `node tests/move-diamond-storm.test.cjs`: PASS (all four dice tiers, AC rider and V2 replay).
- `node tests/move-magma-storm.test.cjs`: PASS (all four dice tiers, Move bonus, CON success/failure, half damage and V2 replay).
- Historical pre-wave checkpoints below record earlier totals and are retained as provenance; current totals are reported by the focused worker gate.
- `node tests/move-coverage.test.cjs --audit`: PASS, 501 executable / 673, 172 pending (historical checkpoint).
- `node scripts/test-move-automation.cjs`: PASS, 64/64 move automation checks; 1,940/1,940 smoke scenarios.
- `node scripts/test-engine.mjs`: PASS, 14/14 suites.
- `node tests/rf2b-v2-combat.test.cjs`: PASS.
- `node scripts/test-phase-7a.cjs`: PASS, 21 assertions.
- `npx.cmd --no-install tsc --noEmit --incremental false`: PASS at the current implementation checkpoint.
- Expanded deterministic parity: PASS, all 5,817 baseline cases matched; 60 additional cases across five new moves.
- `node scripts/inspect-normalized-pending-moves.cjs --summary` and `node scripts/audit-move-capabilities.cjs --check`: PASS.
- `git diff --check`: PASS on the staged implementation commit.

## Manual acceptance

In the sandbox, cast each zone at the maximum legal range; check boundary squares, movement entry once per turn, turn-start damage, overlap/refresh behavior, expiration, concentration cancellation, and Defog inside versus outside its radius. For Electric and Misty Terrain, check radius edges, grounded/Levitate/raised participants, ability suppression, sleeping recovery, status prevention, damage MOVE scaling and expiry. For Psychic Terrain, test its post-caster-turn onset, bonus-action move denial, and release after expiry; for Rototiller, verify the Grass STAB increase for a Grass-type user. Sludge Bomb checks include hit and miss, the target-centered radius, turn-start and first-entry saves, trigger deduplication and caster-turn expiry. Curse checks include both type branches, successful and failed WIS saves, all four level tiers, target turn-end damage, concentration interruption, and V2 replay. Confirm physical dice prompts for Diamond Storm's d4, Magma Storm's saves and damage, and replay the same commands after serializing the V2 snapshot. Authenticated browser/database acceptance was not performed.

## Next steps

1. Implement Grassy Terrain's end-turn healing and grounded Grass MOVE bonus using the reviewed source scope.
2. Continue with shared zone extensions and implement Magic Room with temporary held-item suppression; preserve item ownership and restore effects on expiry.
3. Leave Wonder Room until save remapping is shared across all resolvers, and Smokescreen until oriented wall geometry and cross-wall ranged targeting are supported. Continue with other actionable assigned families in the meantime.

Implementation commit: `711eec2` (`feat(moves): add persistent zone capability`).
