# Charge and release worker report

Branch: `feat/move-charge`

## Completed IDs

- `focus-punch`: spends PP while charging, then makes its normal melee attack as an action on the user's next turn while concentration remains.
- `freeze-shock`: ranged charged attack; natural attack roll 15+ paralyzes. PP is spent once at activation.
- `ice-burn`: next-turn self-centered 30-foot DEX-save area, half damage on success, burn on a save failure by 5+. Includes the user caught at the center.
- `razor-wind`: next-turn self-centered 20-foot DEX-save area, half damage on success; its concentration grants +2 AC until release/cancellation.
- `solar-beam`: next-turn 80-foot by 5-foot line with DEX save and half damage. Harsh sunlight permits same-turn use and doubles MOVE damage.
- `solar-blade`: next-turn melee attack; harsh sunlight permits same-turn use and doubles MOVE damage.
- `sky-attack`: next-turn charge release; approaches to melee range from up to 80 feet, ignoring flying speed and opportunity attacks.
- `skull-bash`: next-turn charge release; approaches to melee range from up to 50 feet, then forces a STR save on hit or knocks the target prone.
- `beak-blast`: charges for its next own turn; a melee hit during the charge burns the attacker, and the next-turn melee release uses 3d8/5d6/4d12/8d8 + MOVE flying damage. This charge does not require concentration, matching its Instantaneous duration.
- `wish`: selects a valid creature within 50 feet on activation, then resolves 3d8/5d6/4d12/8d8 + MOVE healing at the end of the user's next turn. The target and selected MOVE modifier are serializable; an inactive, fainted, or out-of-range target receives no healing.
- `bide`: begins a non-concentration charge, accumulates incoming damage, becomes a ranged release on the next own turn, and deals exactly twice the accumulated damage as typeless damage on a hit. At level 10+, the user can hold through one additional own turn and continues accumulating damage.
- `doom-desire`: makes its attack roll at activation; on a hit, saves the target and MOVE modifier in serializable concentration state, then deals typeless 2d12/3d10/7d6/8d8 + MOVE damage at the beginning of round three. If the original target was switched out, it retargets that trainer's current active Pokémon.
- Charged direct attacks now score as direct attacks for AI when release-ready; AI can release at zero PP because activation already paid the cost.
- `amnesia`: selects one other learned move to lock for 10 rounds and grants +2 to saving throws for that duration.
- `tickle`: after a melee attack during the same turn, uses a bonus action to force a CON save; a failed save inflicts flinched.
- `fusion-bolt`, `fusion-flare`: a second use of the same move during the round doubles its area damage; Fusion Flare thaws its user before attacking.
- `last-resort`: requires using every other known move during the combat; switching out clears the user's move-use history.

Concentrating charge moves are stored as a serializable `move-charge` modifier with move ID, readiness round, and source move-specific state. Beak Blast uses the same release route without being treated as concentration, because its source duration is Instantaneous. Wish uses a typed serializable delayed-heal modifier and resolves on the user's next turn-end. Activation debits PP once. A valid charge release spends its action but no extra PP, uses the shared direct or area resolver, then clears the stored effect; Wish resolves as its scheduled free action.

## Exact pending IDs

`bide`, `bounce`, `dig`, `dive`, `doom-desire`, `fly`, `future-sight`, `outrage`, `phantom-force`, `shadow-force`, `shell-trap`, `sky-drop`, `swords-dance`, `vital-throw`, `copycat`, `instruct`, `metronome`, `mirror-move`, `nature-power`, `sleep-talk`, `mimic`, `throat-chop`.

Within this list, `bounce`, `dig`, `dive`, `fly`, `phantom-force`, `shadow-force` and `sky-drop` require the states worker's untargetable/placement contract. Do not implement a second airborne/underground/vanishing state.

Source decisions to preserve: Bide follows its explicit optional second turn at level 10+ and uses the source's typeless damage phrase after a normal ranged attack roll. Doom Desire follows the prose deadline at the beginning of the third round after activation (activation round counted as round one), consistent with its two-turn duration. Vital Throw's source lets the user choose to hold until next turn and guarantees the later hit, but does not define the immediate-attack alternative or how holding changes resource resolution; it remains unsupported until a source-grounded ruling resolves those omissions. Swords Dance omits level 5 sword count and whether releasing multiple swords grants multiple attacks; Outrage target selection and confusion if incapacitated need a ruling. Throat Chop needs a handbook-grounded sound-move classification. The assigned reaction moves depend on targets' reaction window; the seven untargetable releases depend on states' shared contract.

## Shared contract and paths

- Stored move state and typed modifier: `src/engine/core/types.ts`, helper functions in `src/engine/core/moves/mechanics/charged-move.ts`.
- Concentration interruption/cancellation: `src/engine/core/concentration.ts` and existing `end-concentration` command.
- Readiness at the user's next turn: `src/engine/core/battle.ts` turn-start scheduler.
- Activation/release routing and target mode: `src/engine/core/moves/MoveManager.ts`, `src/engine/core/support-moves.ts`, and `src/engine/core/moves/resolve-support.ts`.
- PP-once release handling: `src/engine/core/moves/resolve-direct.ts` and `src/engine/core/moves/resolve-area.ts`.
- Transient charge AC bonus: `src/engine/core/defensive-effects.ts`.
- Reviewed definitions and source pins: `docs/implementation/reviewed-direct-moves.json`, `docs/implementation/reviewed-area-moves.json`; generated outputs remain compiler-owned.

## Next moves and dependencies

`vital-throw` remains source-blocked as described above. `swords-dance` needs source-specific tests for its AC bonus, level 5 sword count, and whether releasing multiple swords grants multiple attacks; do not infer extra attacks. `shell-trap` requires targets' validated incoming-attack reaction window. `outrage` requires forced repeated actions and confusion scheduling. `future-sight` needs serializable optional delayed attack execution. The seven state-dependent IDs are listed above.

## Verification

- `node tests/move-charge-release.test.cjs` — PASS: four level tiers for direct charge moves, direct and area release, exact PP debit, early-release rejection, turn readiness, status threshold, cancellation, concentration interruption, expiry, transient AC, and Solar same-turn sunlight behavior.
- `node scripts/check-worker-batch.cjs charge tests/move-charge-release.test.cjs` — PASS: enabled `beak-blast` and `wish`; all 529 executable move cases remain green, with 144 pending; normalized integrity, capability audit, TypeScript and diff checks passed. Focused charge suite covered all four level tiers, Beak Blast melee retaliation and next-turn release, Wish delayed healing and cleanup, plus existing charge regressions.
- `node scripts/check-worker-batch.cjs charge tests/move-charge-release.test.cjs tests/move-charge-ai.test.cjs` — PASS: same two move registrations plus AI activation/release at zero PP, damage and cleanup; TypeScript and diff checks passed.
- `node scripts/check-worker-batch.cjs charge tests/move-amnesia.test.cjs` — PASS: Amnesia move choice, restriction, saving throw bonus, PP use and unaffected moves; coverage is 523/673, with 150 pending.
- `node scripts/check-worker-batch.cjs charge tests/move-tickle.test.cjs tests/move-amnesia.test.cjs` — PASS: Tickle prerequisite, bonus action, CON save success/failure and PP, plus Amnesia regression; coverage is 524/673, with 149 pending.
- `node scripts/check-worker-batch.cjs charge tests/move-fusion-history.test.cjs tests/move-tickle.test.cjs` — PASS: same-round Fusion Bolt/Flare multiplier, Fusion Flare thaw, Tickle regression; coverage is 526/673, with 147 pending.
- `node scripts/check-worker-batch.cjs charge tests/move-last-resort.test.cjs tests/move-fusion-history.test.cjs` — PASS: Last Resort history requirement and direct damage, Fusion same-round regression; coverage is 528/673, with 145 pending.
- `node tests/move-coverage.test.cjs --audit` — PASS: 502/673 executable, 171 pending.
- `node scripts/audit-move-capabilities.cjs --write` — PASS; catalog validator confirms 179 source hashes and 171 current pending IDs.
- Expanded deterministic parity — PASS: all 5,817 prior cases and all 496 previous IDs preserved; 72 new cases across the six moves; zero mismatches.
- `node tests/move-point-area-family.test.cjs` — PASS after excluding charge/release line moves from the immediate area test; they are covered by the dedicated charge suite.
- `node scripts/test-engine.mjs` — PASS, 14/14 validators.
- `node scripts/test-phase-7a.cjs` — PASS, 21 lifecycle assertions.
- `node tests/rf2b-v2-combat.test.cjs` — PASS, including V1/V2 equivalence and deterministic replay.
- `node scripts/test-move-automation.cjs` — PASS, 62/62 checks; the four-level sandbox smoke ran 1,944 moves with zero failures.
- `npx.cmd --no-install tsc --noEmit --incremental false` — PASS.
- `node scripts/audit-move-capabilities.cjs --check` and `node scripts/compile-handbook-moves.cjs --check` — PASS; normalized pending-move inspector validates 171 pending IDs and 179 source hashes.
- `git diff --check` — PASS.
- Manual acceptance checklist: charge each move, confirm activation spends one PP/action, attempt and reject early release, end the intervening turns, release at the valid time, inspect normal hit/save and damage evidence, cancel concentration, take damage to fail a concentration check, let an unused charge expire, confirm Beak Blast burns only a melee attacker during charge, confirm Wish heals the selected valid target at next-turn end, and verify Solar Beam/Solar Blade timing and bonus in clear weather versus harsh sunlight.

## Commits

- `d0a17fa` — initial report-only checkpoint; superseded by the implementation checkpoint below.
- `214ed09` — `feat(moves): implement Sky Attack and Skull Bash charge releases` (focused worker gate passed).
- `0757566` — `fix(ai): select charged attacks for release` (focused charge AI gate passed).
- `b7fa29a` — `feat(moves): implement Tickle turn-gated flinch` (focused Tickle and Amnesia regression gate passed).
- `ab25752` — `feat(moves): implement Fusion move round history` (focused area and history gate passed).
- `4a9bff9` — `feat(moves): implement Last Resort move history` (focused history and Fusion regression gate passed).

Current checkpoint: 531/673 moves executable, 142 pending overall (79.0%). Eleven of the 31 assigned IDs are implemented in this branch; 20 owned IDs remain. This batch completed Bide and Doom Desire; Vital Throw remains deferred on its source ambiguity. The next actionable move in the family is Future Sight.
- Earlier charge primitives are present in the branch history; their source and tests are summarized above.

Coordinator reran Bide/Doom Desire focused gate successfully, including TypeScript and source integrity. Combined regression pending.
