# Grounding, turn order and movement worker report

Branch: `feat/move-states`

## Checkpoint: Smack Down

Completed: `smack-down` (assignment source hash retained under the reviewed move audit).

Mechanic: 80 ft ranged rock attack; damage scales 1d8 / 2d6 / 4d4 / 3d10 at levels 1, 5, 10 and 17. On a hit against a raised target only, it applies prone and a grounded modifier through that target's next turn. The shared grounded predicate suppresses Ground immunity while active, and effective flying speed is zero during the effect. Misses and non-raised targets do not receive the rider.

Focused test: `node tests/move-grounding-family.test.cjs` — passed hit/miss, raised checks, prone/grounded state, flight suppression and all four levels. Batch gate: `node scripts/check-worker-batch.cjs states tests/move-grounding-family.test.cjs` — passed compiler generation, coverage/capability audits, normalized source integrity and scope, focused test, TypeScript and diff checks. Current catalog count: 521/673 executable; 152 pending.

Local implementation commit: `b9e420e` (`feat(moves): implement Smack Down grounding rider`).

## Shared contract

`src/engine/core/grounding.ts` exports `isRaised`, `isGrounded`, `applyRaisedState`, and `groundUntilNextTurn`. `groundUntilNextTurn` accepts an optional move ID, defaulting to `thousand-arrows`. Direct-move riders can apply the serializable `grounded` modifier with `throughNextTurn`; `effectiveSpeed(..., 'flying')` returns zero while that modifier is active. Existing charge/target workers can continue using the shared predicate and raised-state helper. Sky Uppercut's exact eligible charge stages still require charge-worker state integration.

## Remaining assigned IDs

 `fissure`, `hyperspace-hole`,  `sky-uppercut`, `spacial-rend`, `splash`,  `teleport`, `thousand-arrows`, `after-you`,  `assist`, `baton-pass`, `beat-up`, `circle-throw`, `dragon-tail`,    `memento`, `parting-shot`, `quash`,  `trick-room`, `u-turn`, `volt-switch`, `whirlwind`, `horn-attack`, `megahorn`, `destiny-bond`.

Known source/contract blockers are limited to affected moves: Splash has unspecified landing/elevation duration; Teleport needs a chosen point command and wild-flee outcome; charge-stage targeting depends on charge/target integration; several area Ground moves need consistent area/save/terrain behavior; switch and roster moves need movement/history/entry callback contracts. Implement compatible moves and contracts as their focused tests permit; do not mark source-conflicted moves executable.

## Checkpoint: Fairy Lock

Completed: `fairy-lock`.

Mechanic: bonus action creates a 40-foot radius centered on the user. Every living active Pokémon in the radius, including allies, receives a serializable `switch-lock` modifier through that Pokémon's next turn; the existing V1 and V2 switch guards enforce it. The range uses the encounter's battlefield distance policy.

Focused test: `node tests/move-switch-lock-family.test.cjs` — passed in/out of radius, expiry metadata and levels 1, 5, 10 and 17. Batch gate: `node scripts/check-worker-batch.cjs states tests/move-switch-lock-family.test.cjs` — passed. Current catalog count: 522/673 executable; 151 pending.


## Checkpoint: Ally Switch

Completed: `ally-switch`.

Mechanic: targets one other active ally within 50 feet and atomically exchanges their serializable battlefield positions. Self and non-ally targets are rejected by existing target eligibility plus the move-specific guard. PP and action use the normal move path.

Focused test: `node tests/move-position-swap-family.test.cjs` — passed target selection, 50-foot placement swap, PP and levels 1, 5, 10 and 17. Batch gate: `node scripts/check-worker-batch.cjs states tests/move-position-swap-family.test.cjs` — passed. Current catalog count: 523/673 executable; 150 pending.


## Checkpoint: Telekinesis

Completed: `telekinesis`.

Mechanic: targets another creature within 20 feet with a CON save. On failure, the target becomes grappled, restrained and raised for up to three rounds while the user concentrates. The concentration links all three target modifiers to its source and move ID; cancellation, incapacitation or the owner leaving battle cleans up linked state. A successful save replaces the user's previous concentration but applies no target condition.

Focused test: `node tests/move-concentration-family.test.cjs` — passed save success/failure, linked state, concentration interruption cleanup and levels 1, 5, 10 and 17. Batch gate: `node scripts/check-worker-batch.cjs states tests/move-concentration-family.test.cjs` — passed. Current catalog count: 524/673 executable; 149 pending.



## Checkpoint: Healing Wish and Lunar Dance

Completed:  `lunar-dance`.

Mechanic: both moves faint their user and retain a one-use pending effect on that owner's battle record. On the next conscious teammate release, Healing Wish restores HP equal to the user's remaining HP at activation and clears status; Lunar Dance fully restores HP and clears status. The pending effect is removed after application. V1 replacement and V2 reserve activation share `applySwitchEntryEffects`.

Focused test: `node tests/move-roster-transition-family.test.cjs` — passed fainting, reserve release, healing amount/full healing, status cleanup, one-use consumption and levels 1, 5, 10 and 17. Batch gate: `node scripts/check-worker-batch.cjs states tests/move-roster-transition-family.test.cjs` — passed. Current catalog count: 526/673 executable; 147 pending.


## Checkpoint: Earthquake and Magnitude

Completed:  `magnitude`.

Mechanic: Earthquake affects its 20-foot radius with DEX saves, 4d4 + MOVE ground damage, half damage on a save, prone on a failure, and doubles damage to a Dig-stage target. It permanently marks traversed area tiles difficult in grid encounters. Magnitude affects its 30-foot radius with DEX saves, half damage on a save, and the source d100 table (1d4, 1d8, 1d10, 1d12, 2d6, 2d8 or 2d12, each plus MOVE).

Focused test: `node tests/move-ground-area-family.test.cjs` — passed saves, damage, prone rider, terrain mutation, Dig double damage and levels 1, 5, 10 and 17. Batch gate: `node scripts/check-worker-batch.cjs states tests/move-ground-area-family.test.cjs` — passed. Current catalog count: 528/673 executable; 145 pending.


## Checkpoint: Thousand Waves

Completed: `thousand-waves`.

Mechanic: a directed 60-foot Ground cone makes a DEX save and deals 2d8 + MOVE ground damage, halved on a success. Failed saves receive a persistent switch lock linked to the caster; existing concentration cleanup removes it when the caster faints or leaves battle.

Focused test: `node tests/move-switch-restriction-family.test.cjs` — passed failed/successful saves, lock application and cleanup, deterministic replay, and levels 1, 5, 10 and 17. Batch gate: `node scripts/check-worker-batch.cjs states tests/move-switch-restriction-family.test.cjs` — passed. Current catalog count: 529/673 executable; 144 pending.


## Checkpoint: Memento

Completed: `memento`.

Mechanic: Memento faints its user and applies a two-round incapacitation modifier to the target. Incapacitation blocks actions and movement; the modifier also grants attackers advantage, forces STR/DEX saves to fail, and prevents switching in V1 and V2.

Focused test: `node tests/move-memento-family.test.cjs` � passed fainting, incapacitation, duration flags, deterministic replay and levels 1, 5, 10 and 17. Batch gate: `node scripts/check-worker-batch.cjs states tests/move-memento-family.test.cjs` � passed focused test, TypeScript and integrity checks. Current catalog count: 530/673 executable; 143 pending.

Integration note: Teleport's normalized record marks `starterPriority: true`, while the generated capability audit marks it false. The focused gate's normalized integrity check fails on that mismatch if Teleport is enabled. Teleport stays pending until the coordinator reconciles the shared normalization/audit metadata; no shared ledger was edited.

## Checkpoint: Fissure

Completed: `fissure`.

Mechanic: the move rolls an unmodified d20, only a natural 20 affects the target, raised targets are immune, and targets at least 10 levels above the user cause automatic failure. A successful fissure faints the target and marks the 20-foot radius around its position as difficult terrain on grid battlefields.

Focused test: `node tests/move-fissure-family.test.cjs` � passed natural-20 success, non-20 failure, level cutoff, raised-target exclusion, terrain radius, deterministic replay and levels 1, 5, 10 and 17. Batch gate: `node scripts/check-worker-batch.cjs states tests/move-fissure-family.test.cjs` � passed. Current catalog count: 531/673 executable; 142 pending.

## Checkpoint: Thousand Arrows

Completed: `thousand-arrows`.

Mechanic: a 30-foot radius within 100 feet receives a DEX save and 2d8/2d10/3d10/4d12 + MOVE Ground damage, half on a save. The move can affect airborne/Flying targets despite Ground immunity. Failed saves leave a target grounded through the end of its next turn; successful saves do not.

Focused test: `node tests/move-thousand-arrows-family.test.cjs` � passed raised Flying target damage, failed-save grounding, successful-save half damage without grounding, deterministic replay and levels 1, 5, 10 and 17. Batch gate: `node scripts/check-worker-batch.cjs states tests/move-thousand-arrows-family.test.cjs` � passed. Current catalog count: 532/673 executable; 141 pending.

## Checkpoint: Thousand Arrows

Completed: `thousand-arrows`.

Mechanic: a 30-foot radius within 100 feet receives a DEX save and 2d8/2d10/3d10/4d12 + MOVE Ground damage, half on a save. Airborne and Flying targets can be hit despite Ground immunity. Failed saves leave the target grounded through the end of its next turn; successful saves do not apply grounded.

Focused test: `node tests/move-thousand-arrows-family.test.cjs` � passed airborne target damage, failed-save grounding, successful-save half damage without grounding, deterministic replay and levels 1, 5, 10 and 17. Batch gate: `node scripts/check-worker-batch.cjs states tests/move-thousand-arrows-family.test.cjs` � passed. Current catalog count: 532/673 executable; 141 pending.
