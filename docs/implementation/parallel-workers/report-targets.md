# Multi-target selection worker report

## Bulk completion checkpoint: multi-target faint handling

- Completed IDs: none; this checkpoint fixes the existing owned multi-target contract before enabling new moves.
- Change: ordered repeated-target projectiles now record `target-unavailable` and skip further attacks once an earlier projectile faints that target. The result still includes every selected projectile and PP/action are charged only for the move.
- Focused gate: `node scripts/check-worker-batch.cjs targets tests/move-multi-target-selection.test.cjs` — PASS (compiler, coverage/capability audits, focused test, TypeScript, diff check).
- Tests: `tests/move-multi-target-selection.test.cjs`; gate TypeScript check.
- Commit: `6af5442` (`fix(moves): skip fainted repeated targets`).
- Cross-worker contracts: none.

Branch: `feat/move-targets`
Base: `7deff63`
Implementation commit: `0349ff5` (`feat(moves): add chosen-target move resolution`).
## Assigned move status

Completed (8/10): `dual-chop`, `fire-blast`, `gear-grind`, `hyperspace-fury`, `origin-pulse`, `precipice-blades`, `twineedle`, `zing-zap`.

Pending (2/10):

- `swift`: target selection and per-target automatic projectiles are supported by the new engine path, but move registration remains deferred until the States worker exposes its untargetability predicate and exceptions. Integration contract: export/use a shared target eligibility predicate from the States capability in `battleMoveTargetEligible` (or its owning common eligibility helper); for Swift only, allow targets in Dig/Fly/Bounce-like unavailable states as described by the handbook. Add Swift's automatic 1d4 projectile count, no-MOVE bonus, and focused tests for ordinary target rejection, Swift exception, and source rules before registering it.
- `psycho-shift`: requires command fields for selected condition and status source, an eligible creature selector, recipient consent for a willing ally, and WIS save/transfer resolution. Carry the fields through `BattleMoveInput`, persistent attack command, API validation, sandbox/saved UI, V1 and V2 combat. Add tests for self source, willing ally source/consent, invalid condition, save outcomes, and one PP/action debit. No other worker capability is currently identified; behavior must follow the local handbook text rather than inferred game behavior.

## Shared engine contract added

- `BattleMoveInput.targetIds?: string[]` is the optional ordered selection; existing `targetId` callers remain valid.
- `chosenTargetMoves`, `chosenTargetCount`, and `chosenTargetMinimum` in `src/engine/core/moves/multi-target.ts` define projectile count and repeat/distinct policy. The shared battle resolver validates selection before spending resources, resolves each target independently in selection order, advances deterministic RNG per resolution, spends PP/action once, and increments the encounter version once.
- `MoveTargetResolution` in `src/engine/core/attack-breakdown.ts` carries target-specific evidence through prototype, persistent combat, V1/V2 results/events and saved battle state.
- API input accepts a bounded `targetIds` array; the battle UI shows the appropriate number of target selectors and submits the same contract for sandbox and saved encounters.

## Source rulings recorded in implementation

- Dual Chop and Gear Grind permit repeating a target; the other implemented multi-target projectiles require distinct targets. Fire Blast accepts one or two targets.
- Fire Blast burns only on a failed DEX save by at least 5.
- Hyperspace Fury allows all chosen creature targets, automatically hits with dark damage, bypasses avoidance reaction windows, grants advantage on attacks against its user through the beginning of the user's next turn, and uses 3/4/5/6 projectiles at levels 1/5/10/17.
- Twineedle and Zing Zap apply their handbook natural-roll status riders on a miss as well as a hit.
- Swift and Psycho Shift remain unregistered until their stated mechanics are complete.

## Verification

Passed on this checkpoint:

- `node tests/move-multi-target-selection.test.cjs`
- `node tests/move-coverage.test.cjs --audit` (504/673 automated, 169 pending)
- `node scripts/audit-move-capabilities.cjs --write`
- `node scripts/inspect-normalized-pending-moves.cjs --summary` (8 assigned IDs completed; catalog's 2 other non-baseline live moves are outside this assignment)
- `node scripts/test-move-automation.cjs` (62/62 checks; 1,952/1,952 level smoke cases)
- `node scripts/test-engine.mjs` (14/14 suites)
- `node tests/rf2b-v2-combat.test.cjs`
- `node scripts/test-phase-7a.cjs` (21 lifecycle assertions)
- `npx.cmd --no-install tsc --noEmit --incremental false`
- `git diff --check`
- Expanded parity capture/compare: 5,913 deterministic responses across 504 moves; 496 old IDs retained, 8 added IDs, 5,817 existing cases and 96 new cases; no mismatches.

## Manual acceptance checklist

- In sandbox and saved encounters, select the listed targets in order; verify the selector count, repeat/distinct rules, and primary-target compatibility.
- Confirm each target gets an independent roll/save/damage/status result and the result/event history identifies each target.
- Confirm one PP/action debit and one encounter version increment for the whole chosen-target move, including a mix of hit/miss and save outcomes.
- Replay the same seed and command and confirm identical ordered per-target outcomes.
- Verify Hyperspace Fury's bypass/advantage duration and Fire Blast's save-margin burn at the encounter UI.

## Resume sequence

1. Merge this worker branch through the coordinator's normal integration process; do not cherry-pick partial generated outputs independently of the manifest/ledger.
2. For Swift, coordinate the States predicate export, wire the Swift exception into shared target eligibility, add count/bonus behavior and tests, then update manifest/ledger/audits only after implementation is executable.
3. Implement Psycho Shift's condition/source/consent command path end-to-end across API, UI, sandbox, persistent V1 and V2; verify handbook save and transfer behavior before registration.
4. Run the worker verification suite and expanded parity comparison, update this report with final commit hashes, and commit locally.

## Bulk completion checkpoint: spore reaction family

- Completed IDs: `spore`, `stun-spore`.
- Mechanics: both are offered as ordered V2 reactions only against melee attacks. Spore uses the user's selected/recommended Move Power for its DC and a WIS save to inflict sleep; Stun Spore uses its CON Move Power and a CON save to inflict paralysis. Failed saves apply through shared status immunity and cleanup rules. The incoming attack continues after the reaction.
- Focused gate: `node scripts/check-worker-batch.cjs targets tests/move-spore-reactions.test.cjs` — PASS (compiler, coverage/capability audits, normalized integrity and scope, focused test, TypeScript, and diff checks).
- Test: `tests/move-spore-reactions.test.cjs` covers both failed saves, ranged exclusion, reaction and PP debit, attack resolution and deterministic command replay.
- Overall automation: 522/673 (77.6%); 151 pending.
- Assigned IDs: 2/34 complete; 32 remain.
- Implementation commit: `1b417c7` (`feat(moves): add spore reaction moves`).
- Cross-worker contracts: none.

## Bulk completion checkpoint: multi-target correctness and simple reactions

- Completed IDs: `counter`, `struggle-bug`, `crafty-shield`. Earlier completed IDs remain `spore` and `stun-spore`.
- `Counter`: offered after a confirmed melee hit; resolves a melee reaction attack and opportunity attack metadata with 1d4/1d6/1d8/2d6 by levels 1/5/10/17 plus MOVE damage on hit.
- `Struggle Bug`: offered after a confirmed melee hit; resolves a melee reaction attack with 1d6/1d10/2d8/5d4 by levels 1/5/10/17 plus MOVE damage on hit.
- Both retaliation moves resolve against the attacker using deterministic encounter RNG, damage typing/defenses, one reaction and one PP. An incoming attack miss or ranged attack does not open this window.
- `Crafty Shield`: offered after save-based move conditions and direct/area move status riders are proposed, before application. The recipient or an ally within 5 feet can cancel the status by spending one reaction and PP.
- Normalized source hashes were validated by the worker gate; no source rulings were added.
- Focused gate: `node scripts/check-worker-batch.cjs targets tests/move-simple-reactions.test.cjs` — PASS (compiler, coverage/capability audits, normalized integrity/scope, focused tests, TypeScript, and diff check).
- Test: `tests/move-simple-reactions.test.cjs` covers level bands 1/5/10/17 for both retaliation moves, PP/reaction costs, save-based and attack-rider Crafty Shield offers/cancellation/decline, and deterministic replay.
- Overall automation: 525/673 (77.9%); 148 pending.
- Assigned IDs: 5/34 complete; 29 remain.
- Local implementation commit: see this checkpoint commit in branch history.
- Cross-worker contracts: none.

### Manual acceptance checklist

- Confirm a hit from a melee move offers each learned retaliation reaction; miss and ranged attacks offer neither.
- Select Counter or Struggle Bug and verify the reaction attack roll, correct level dice, MOVE bonus, typing/defenses, one PP/reaction debit, and replayed outcome.
- Apply a failed-save status move and a direct status rider to a recipient with an allied Crafty Shield user within 5 feet; decline and select the shield, then confirm cancellation and one PP/reaction debit.
- Repeat the Crafty Shield setup with the user outside 5 feet and confirm no offer.

## Bulk completion checkpoint: damage reaction

- Completed ID: `metal-burst`.
- Mechanics: on a damaging melee hit, Metal Burst opens before-damage resolution. A disadvantaged melee attack returns the incoming damage amount as Steel damage, capped at five times the reacting user's level, with Steel effectiveness and target defenses applied. The incoming attack still resolves.
- Focused gate: `node scripts/check-worker-batch.cjs targets tests/move-hit-damage-reactions.test.cjs` — PASS (compiler, coverage/capability audits, normalized integrity/scope, focused test, TypeScript, diff check).
- Test: `tests/move-hit-damage-reactions.test.cjs` covers melee trigger, ranged exclusion, disadvantaged hit, capped type damage, PP/reaction debit, and deterministic replay.
- Overall automation: 526/673 (78.2%); 147 pending.
- Assigned IDs: 6/34 complete; 28 remain.
- Local implementation commit: see the damage-reaction checkpoint in branch history.
- Cross-worker contracts: none.

### Manual acceptance checklist

- Confirm Metal Burst is offered only when a melee attack deals damage, not on misses or ranged hits.
- Select it and confirm the disadvantage roll; on a hit, verify returned Steel damage equals the incoming amount capped at 5 × user level, then applies Steel effectiveness and defenses.
- Confirm the incoming hit also resolves and the reaction spends one PP and reaction; replay the same command and seed.

## Bulk completion checkpoint: damage reroll reaction

- Completed ID: `attract`.
- Mechanics: when an attack with a damage roll hits the user, Attract offers a CHA save against the user's Move DC. On failure, it rerolls the original damage dice and uses the lower post-defense result. Success or decline leaves the original damage; selection spends one PP and reaction.
- Focused gate: `node scripts/check-worker-batch.cjs targets tests/move-attract-reaction.test.cjs` — PASS (compiler, coverage/capability audits, normalized integrity/scope, focused test, TypeScript, diff check).
- Test: `tests/move-attract-reaction.test.cjs` covers save failure and success, selected and declined offers, damage reroll, resource costs, and deterministic replay.
- Overall automation: 527/673 (78.3%); 146 pending.
- Assigned IDs: 7/34 complete; 27 remain.
- Local implementation commit: see the damage-reroll checkpoint in branch history.
- Cross-worker contracts: none.

### Manual acceptance checklist

- Confirm Attract is offered after the user takes damage from an attack with rolled damage.
- Select Attract and confirm the attacker rolls CHA against the user's Move DC; on failure, compare the original and rerolled damage totals and use the lower after defenses.
- Confirm success and decline preserve original damage, selected reactions spend one PP/reaction, and all results replay identically.


## Coordinator completion: Grudge

Focused gate and Grudge direct/area lethal reaction tests passed. 528/673 registered on this branch; combined regression pending.
