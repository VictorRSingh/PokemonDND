# Dynamic types and abilities worker report

## Result

Previously implemented IDs: `forests-curse`, `soak`, `trick-or-treat`, `reflect-type`, and `worry-seed`.

Focused checkpoints complete `entrainment`, `role-play`, `skill-swap`, `lunge`, `weather-ball`, `flying-press`, `conversion`, `hidden-power`, and `camouflage`. Pending assigned IDs are `burn-up`, `conversion-2`, `electrify`, `judgment`, `multi-attack`, `natural-gift`, `revelation-dance`, `simple-beam`, `techno-blast`, `transform`, `belch`, `bestow`, `bug-bite`, `embargo`, `fling`, `happy-hour`, `incinerate`, `pay-day`, `pluck`, `recycle`, and `spectral-thief`.

The active capability audit reports 529/673 executable (78.6%), with 144 pending globally and 21 in this worker's allocation.

## Implemented mechanics

- Forest's Curse, Soak and Trick-or-Treat make the source-defined CON, CON and CHA saves. Failure replaces the target's effective type for three rounds; success leaves it unchanged. Soak uses its 50-foot catalog range; Forest's Curse and Trick-or-Treat use 30 feet.
- Reflect Type copies the target's current effective typing for ten rounds, uses its 40-foot catalog range, and participates in concentration cleanup.
- Worry Seed makes a CON save and replaces the target's currently selected ability with Insomnia for ten rounds on failure. This follows the encounter's single selected-ability model.
- Conversion selects one elemental type from a move the user currently knows and applies it as a one-turn defensive type. This changes incoming matchup calculations only; native typing and offensive STAB remain unchanged. The choice is validated through local, V1/V2, AI, and persistent command paths.
- Hidden Power rolls a deterministic d20 for its damage type; results 19 and 20 reroll until a type from the source's 1–18 table is obtained. Attack evidence records the resolved type. Level damage is 1d10, 2d8, 5d4, then 4d8 at levels 1, 5, 10, and 17.
- Camouflage applies a user-selected DM ruling as a one-turn defensive type. The encounter command validates elemental types, and native offensive typing remains unchanged. The one-turn expiry is a project timing assumption because the move text gives no duration. Terrain-specific automatic mapping remains a DM decision rather than an inferred default.
- Effective typing is combatant-local. Direct and area move STAB queries and target type-effectiveness queries use the override. No species or catalog definitions are mutated. Dual-type effectiveness uses the existing monotype reference data and clamps to the engine's 0.5–2 scale, retaining immunity at 0.
- Ability handlers resolve an encounter-local override through `effectiveAbilityId`; suppression still disables the ability. Generic ability resolution uses the catalog definition for a temporary replacement.

## Shared contracts and paths

- `effectivePokemonTypes(pokemon, native)` in `src/engine/core/effective-types.ts`
- `effectiveAbilityId(pokemon)` in `src/engine/core/effective-abilities.ts`
- Encounter-local `type-shift`, `reflect-type` and `ability-shift` modifiers in `src/engine/core/types.ts`
- Type effectiveness integration in `src/engine/core/immunity-effects.ts`; STAB integration in `src/engine/core/moves/resolve-direct.ts` and `src/engine/core/moves/resolve-area.ts`
- Ability integration in `src/engine/core/ability-effects.ts` and Plus/Minus lookups in `src/engine/core/concentration.ts`
- Move implementations in `src/engine/core/moves/definitions/type-replacement.ts` and `src/engine/core/moves/definitions/worry-seed.ts`

Zones can query the current combatant with `effectivePokemonTypes` or `effectiveAbilityId`. The zone worker's mechanics have not been integrated or tested against these new modifiers on this branch.

## Deferred dependencies and source rulings

- Burn Up remains pending because the source range header says Self (15-foot circle), while the prose says a 5-foot radius centered on a point in range. Its combat-long type removal also needs the agreed point-area contract.
- Conversion 2 needs typed attack-damage history and a choice of qualifying attack/type.
- Electrify needs a post-hit reaction hook that can rewrite the triggering move's damage type. Entrainment, Role Play, and Skill Swap now use the engine's one selected ability per Pokémon; moves that set Simple remain deferred until Simple's stat-stage behavior exists.
- Flying Press needs a selected damage type and Fighting-only STAB contract.
- Judgment and Techno Blast need verified plate/Drive item mappings and default behavior. Natural Gift needs berry ID reconciliation and a reviewed consumption rule. Transform needs temporary copied-profile, owner-rating and copied-move resource semantics.
- Multi-Attack does not specify a choice for dual-type users. Revelation Dance does not specify non-Oricorio behavior or a verified form mapping. Weather Ball omits attack/save procedure and a clear-weather default.
- Worry Seed wording says “replace the user's choice of ability”; this implementation interprets the singular slot as the target's selected ability, replaced with Insomnia. Ability choice semantics for multi-ability moves remain unresolved.
- Temporary dual-type effectiveness uses the existing 0.5–2 non-stacking engine scale. Cross-worker combinations with zones and other type-dependent abilities remain integration work.

## Verification

### Ability replacement family checkpoint

- Implemented `entrainment` (WIS save; copies the user's selected ability to the target), `role-play` (WIS save; copies the target's selected ability to the user), and `skill-swap` (WIS save; exchanges selected abilities). Failed saves apply encounter-local overrides for ten rounds; successful saves leave both selections unchanged. Ranges follow the local descriptions: 60, 50, and 50 feet, respectively.
- The engine stores one selected ability per Pokémon, so the selected ability is the one replaced/copied. This implementation does not alter species catalog data.
- `simple-beam` remains pending because the assigned Simple ability's stat-stage behavior is not implemented; assigning that ability without its effect would be an incomplete move.
- Gate: `node scripts/check-worker-batch.cjs types tests/move-types-ability-family.test.cjs` passed. The focused table covers levels 1, 5, 10, and 17, save success/failure, each transfer pattern, ten-round modifier duration, catalog ranges, and deterministic V2 replay through the sandbox helper.
- Lunge uses Water damage because that is the explicit damage type in its description, although the move catalog labels the move Bug. On a natural roll of 15 or higher, the target receives next-attack disadvantage even if the attack misses.
- Weather Ball follows its source table: sun Fire, rain Water, sandstorm Rock, hail/snow Ice, otherwise Normal. Foggy/cloudy states are absent from the encounter weather model and are not invented.
- Flying Press requires a Fighting or Flying choice in V1/V2, local UI, and the persistent command API. Its selected type controls effectiveness; the Fighting-only STAB rule is enforced. The automated opponent uses a valid Fighting choice.
- Gate: `node scripts/check-worker-batch.cjs types tests/move-types-dynamic-family.test.cjs` passed. Focused cases cover Lunge's natural 14/15 threshold on hit and miss, Weather Ball's six modeled weather states, Flying Press type selection/effectiveness/STAB/AI, levels 1/5/10/17, and deterministic V2 replay.
- Conversion: `node scripts/check-worker-batch.cjs types tests/move-types-overrides-family.test.cjs` passed. Cases cover choice validation against known typed moves, defensive matchup changes, unchanged STAB, bonus action/PP, and one-turn expiry.
- Hidden Power: `node scripts/check-worker-batch.cjs types tests/move-types-hidden-power.test.cjs` passed. Cases cover all 18 table entries, both reroll faces, recorded damage type, level 10 dice, deterministic replay, compilation and TypeScript.
- Camouflage: `node scripts/check-worker-batch.cjs types tests/move-types-camouflage.test.cjs` passed. Cases cover the DM-selected defensive type, runtime validation, action/PP use, unchanged native typing, one-turn expiry and TypeScript.
- Checkpoint total after regeneration: 529/673 executable (78.6%); 144 remain globally, 21 remain in this worker's allocation.

### Prior type-effect checkpoint

- `node tests/move-coverage.test.cjs --audit`: 501/673, focused cases exercise levels 1, 5, 10 and 17, save success/failure, temporary typing, effectiveness, STAB, ability replacement and replay paths.
- `node scripts/audit-move-capabilities.cjs --write`: passed; capability audit reports 501 executable and 172 pending.
- `node scripts/inspect-normalized-pending-moves.cjs --summary`: passed; source hashes verified for all 179 snapshot entries.
- `node scripts/test-move-automation.cjs`: 61/61 checks passed, including all move suites and 1,940 sandbox smoke executions.
- `node scripts/test-engine.mjs`: 14/14 suites passed.
- `node tests/rf2b-v2-combat.test.cjs`: passed.
- `node scripts/test-phase-7a.cjs`: 21 lifecycle assertions passed.
- `npx.cmd --no-install tsc --noEmit --incremental false`: passed.
- Expanded parity: 5,817 existing deterministic cases had zero mismatches; 60 new cases were captured for the five added moves. Output was kept in TEMP.
- `git diff --check`: passed.

## Manual acceptance checklist

- [ ] Verify Entrainment, Role Play, and Skill Swap against a Pokémon with a different selected ability; failed WIS saves should produce the described copy or exchange, and successful saves should leave both abilities unchanged.
- [ ] Use Weather Ball in clear weather, sun, rain, sandstorm, hail, and snow; confirm the resulting attack uses Normal, Fire, Water, Rock, Ice, and Ice damage respectively.
- [ ] Use Flying Press with Fighting and Flying choices, verify effectiveness and Fighting-only STAB, and confirm missing or invalid choices are rejected by the engine and persistent API.
- [ ] Use Conversion to choose a type from a currently known move; confirm incoming type effectiveness changes for one turn, offensive STAB stays native, and invalid/unknown types are rejected.
- [ ] Use Hidden Power and confirm the random type appears in attack evidence, 19/20 reroll, and the damage type is stable when replaying the same encounter command.
- [ ] Use Camouflage with the DM-selected terrain type; confirm incoming matchup changes for one turn, outgoing STAB stays native, and the original type returns at expiry.
- [ ] End ten rounds and confirm temporary ability overrides expire. Confirm the species catalog remains unchanged.

- [ ] In a battle, fail each type-replacement save and confirm the type affects incoming effectiveness and matching outgoing STAB; pass each save and confirm no type change.
- [ ] Verify Soak works at 50 feet and the other two replacement moves at 30 feet; let three target turns expire and confirm native typing returns.
- [ ] Use Reflect Type on a dual-type target, confirm both effective types and matching STAB, then end concentration, recall, and wait ten rounds to confirm restoration.
- [ ] Fail Worry Seed against a selected-ability target, confirm Insomnia blocks sleep while active, then verify the selected ability returns after ten rounds.
- [ ] Repeat in V1 local sandbox and saved V2 encounter; reload a saved encounter and verify effective state serializes and replays deterministically.

## Commit

Implementation commit: `384deb5` (`feat(moves): implement dynamic type effects`). The report is finalized in a follow-up documentation commit.
