# Grounding and untargetable states worker report

Branch: `feat/move-states`
Base: `9dbcfbaeae7988fefb1b282e4c1e3079805e8561`

## Move status

Completed: none.

Pending: earthquake, fissure, hyperspace-hole, magnitude, sky-uppercut, smack-down, spacial-rend, splash, telekinesis, teleport, thousand-arrows.

No move was enabled partially. The assigned descriptions rely on unresolved cross-command behavior that is not yet complete: terrain mutation and Ground-specific area exceptions; untargetable charge stages; legal teleport/placement and wild flee; shared area selection; or an Ethereal state with exact return timing. Telekinesis also needs concentration-linked Raised state and target/attack exceptions. These remain pending until the relevant whole behavior can be registered and tested.

## Shared state contract added

`src/engine/core/grounding.ts` defines:

- `isRaised(state, target, registry?)` and `isGrounded(state, target, registry?)` as the shared predicates. Native Flying typing, positive elevation, Magnet Rise and serialized `raised` state contribute to raised status. The explicit `grounded` modifier overrides those sources.
- `applyRaisedState(target, sourceId, moveId, appliedRound, expiresRound)` for charge/state owners. It stores source, move ID and expiry on the combatant snapshot; callers remain responsible for command timing and cleanup.
- `groundUntilNextTurn(target, sourceId, round, expiresRound)` for grounding effects. Its current move attribution is `thousand-arrows`; once Thousand Arrows is implemented this helper should be called only after a failed save and should use expiry at the target's next own turn.

Charge-worker integration contract: a charge move should use `applyRaisedState` with its own move ID, actor ID as `sourceId`, activation round, and the release/cancel expiry round. A release command must validate the expected move ID and target legality before removing that matching raised modifier. Do not clear another move's state. Sky Uppercut must be allowed to select an untargetable target only when its raised modifier's `moveId` is `fly`, `bounce`, or `sky-drop` and its source actor is in range. This worker did not change charge commands or their UI/AI.

`src/engine/core/immunity-effects.ts` now shares the raised predicate for Ground immunity, while preserving the existing Roost and Miracle Eye behavior and allowing an explicit grounded state to remove native Flying Ground immunity. `src/engine/core/environment.ts` routes terrain ground checks through the shared predicate. The combatant modifier union includes the serializable `raised` and `grounded` kinds.

## Checks

- `node tests/grounding-state.test.cjs` — passed (raised/Flying immunity, grounded override, Magnet Rise, serialized charge state and terrain activation).
- `node tests/move-immunity-family.test.cjs` — passed after preserving existing Miracle Eye behavior.
- `node tests/move-sweep-compatible.test.cjs` — passed after preserving Roost's Flying-type immunity override.
- `node scripts/inspect-normalized-pending-moves.cjs --summary` — catalog validation passed; 179 snapshot entries and source hashes verified.
- `node tests/move-coverage.test.cjs --audit` — passed; 496 executable, 177 pending.
- `node scripts/audit-move-capabilities.cjs --write` — passed; generated counts remain 496/177.
- `node scripts/test-move-automation.cjs` — passed 61/61 checks and 1,920 smoke executions across levels 1, 5, 10 and 17.
- `node scripts/test-engine.mjs` — passed 14/14 suites.
- `node tests/rf2b-v2-combat.test.cjs` — passed all V2 combat assertions.
- `node scripts/test-phase-7a.cjs` — passed 21 lifecycle assertions.
- `npx.cmd --no-install tsc --noEmit --incremental false` — passed.
- `git diff --check` — passed.
- Expanded parity: 5,817 existing deterministic responses compared, 0 mismatches; 496 registered IDs retained and no new move IDs.
- Commit: `1157794` (`feat(moves): add grounding state contract`).

## Manual acceptance checklist

- [ ] Flying type and positive elevation report raised; ordinary grounded target reports grounded.
- [ ] Magnet Rise makes its recipient raised and immune to ordinary Ground attacks.
- [ ] A matching serialized grounded effect overrides Flying and Magnet Rise immunity and enables grounded terrain behavior.
- [ ] Roost's temporary Flying immunity removal and Miracle Eye behavior retain their prior results.
- [ ] Future charge state expiry removes only the modifier whose move ID and source match; release target exceptions follow the assigned move's exact rules.
- [ ] Each of the 11 assigned moves receives full sandbox and V2 command coverage before being marked executable.
