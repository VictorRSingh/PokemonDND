# Codex parity batch report — 2026-12-04

## Scope and source evidence

Reviewed Sky Drop, Future Sight, Swords Dance, Outrage, After You, and Roar of Time against the exact local descriptions in `docs/implementation/normalized-pending-moves.json`, backed by `public/data/move_list.json`. The source hashes match the six entries in `move-capability-audit.json`:

| Move | Local source hash | Relevant rule reviewed |
| --- | --- | --- |
| Sky Drop | `2bc0037bd36624141201cd138034370a76bd1c59f7d2858e6d2247a2379b5eb9` | Hit grapples; target can spend its next action on a STR save; a failed escape and maintained concentration permit a next-turn action to release. |
| Future Sight | `e1895861b7c50b1053922bb6654b2a69ef34bb4ff71aa060b9ef438577730328` | Immediate attack or delayed free attack during the next three rounds; ranged attack within the listed range; concentration. |
| Swords Dance | `2268f7017e7438f22fd619b5ed481c71b965fc50b8769084e7a4b1b349e7f69b` | Concentration grants +1 AC; release on a later-turn bonus action as a ranged attack; three swords at level 10 and four at level 17. |
| Outrage | `1dcb82dd6e184aa4910d50c116602e3a72bd12c61f44d9f4d2668962b2147a1e` | Automatic escalating damage over three rounds; concentration break or incapacitation stops it; confusion on completion or concentration break. |
| After You | `c6f97e3679a685458509f0258ffbcee2ed254ff213a3c842669a9bf792a3c187` | A creature that has not acted this round immediately takes its turn, then returns to normal order next round. |
| Roar of Time | `e56fc50181a45c41b608cfc9e2b146d3a3325b9df6107869d1880cd47685c172` | Each creature that fails the WIS save by at least 5 can be the target of another action; Roar of Time cannot be that action; attacks are barred until after the user's next turn ends. |

## Change made

Roar of Time previously rolled an extra 1d4 and capped the granted actions at that random count. The local move description grants an additional action for each qualifying creature and gives no random cap. The engine now records one eligible extra action per qualifying target, without an extra dice roll. The existing checks still restrict each action to a listed target, reject Roar of Time as the extra move, and clear the remaining actions when the allowance is used.

Added `tests/move-parity-six.test.cjs`. Its deterministic multi-target scenario confirms at least two qualifying targets receive one extra action each, actions resolve against those targets, the allowance clears, and attack recharge remains active.

## Findings and limits by move

- **Sky Drop:** Existing `battleMoveTargetEligible` binds the charged release to the original target and requires that target's Sky Drop grapple. A successful escape removes that grapple, making release ineligible. No change was needed. The focused stateful test covers initial grapple and release; a successful escape sequence was not separately executed in this batch.
- **Future Sight:** Immediate and delayed releases and their action/PP behavior are covered by the existing stateful test. The description permits a free action at any time, including off-turn. The current command model accepts moves only for the active actor; an off-turn implementation needs an authority-safe queued command and deterministic replay design. This remains unsupported and is not represented as verified parity.
- **Swords Dance:** The existing stateful test covers AC charge and bonus-action release. The local source specifies sword counts at levels 10 and 17 but does not detail whether multiple swords change attack count or damage. No additional interpretation was introduced; level-scaled multi-sword behavior remains a parity review item.
- **Outrage:** Existing stateful coverage confirms the three escalating rounds, action consumption, single PP debit, and confusion after completion. The source does not specify how to choose a later target if the initial target is no longer valid, so current retargeting behavior remains an unresolved ruling. Incapacitation behavior was inspected but not separately exercised in this batch.
- **After You:** Existing V2 stateful coverage confirms immediate turn order and restoration of the caster's remaining action budget. The implementation requires an upcoming individual initiative turn; shared/legacy initiative has no equivalent per-creature cursor. That mode remains unsupported pending an initiative-authority design.
- **Roar of Time:** Its attack recharge and constrained extra action passed the existing interaction check. The new test covers multiple qualifying targets. The tests do not exhaust every save-margin, target-death, or alternate-action restriction edge case.

These checks do not upgrade any move's handbook parity classification. They verify the specific behaviors described above, not full rules parity.

## Verification

- `node tests/move-parity-six.test.cjs` — passed; `Roar of Time source-parity assertions passed`.
- `node tests/move-final-stateful.test.cjs` — passed; 11/11 checks, including Sky Drop, Future Sight, Swords Dance, Outrage, and After You.
- `node tests/move-final-interactions.test.cjs` — passed; 19/19 checks, including Roar of Time.
- `node scripts/test-engine.mjs` — passed; 14/14 suites.
- `npx.cmd tsc --noEmit` — passed. PowerShell blocked the `npx` script shim under its execution policy, so the equivalent Windows command shim `npx.cmd` was used.
- `git diff --check` — passed; Git emitted only existing LF-to-CRLF working-copy notices.

## Manual acceptance checklist

- [ ] In a V2 encounter, make at least two creatures fail Roar of Time by 5 or more; confirm one valid extra action is available against each and Roar of Time itself is rejected as an extra action.
- [ ] Confirm the user's attack recharge still prevents attacks through the end of its next turn.
- [ ] For Future Sight, verify delayed release within its three-round window and concentration interruption; off-turn release remains unimplemented.
- [ ] For Sky Drop, let the grappled target pass or fail its STR escape save and confirm only a failed escape permits release.
- [ ] Exercise After You with an upcoming individual turn in V2; shared/legacy initiative is outside current support.

## Recommended next family

Continue with the switching/reserve authority family from the handoff plan. Keep Future Sight off-turn actions and shared/legacy After You deferred until their command authority and initiative models are specified.
