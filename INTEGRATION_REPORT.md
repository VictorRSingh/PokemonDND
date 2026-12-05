# Pokémon DnD move integration validation

Branch integration/moves-20261204T184214Z at 85adc0482547ff511f57daa5848643c6912ce325. This report records local integration validation only. No commit, push, deployment, database, browser, or network action was performed.

## Catalogue and status

- Distinct source catalogue: **673/673**.
- Registered IDs: **673/673**.
- Executable routes: **673/673**. Mind Blown and Plasma Fists are two unavailable learnset references outside these 673 source rows. A route does not prove complete behavior.
- Worker finish-report mechanic evidence: **39**; another **477** moves have progress-ledger evidence only, and **157** have no worker record. Ledger status strings are stale metadata, not current verdicts.
- Moves with a named focused test cited in preserved worker evidence and whose suite passed here: **334**. The other **339** have aggregate-suite evidence but no per-move focused citation reconciled here.
- Hash-pinned exact handbook verification: **157**. This is separate from runtime implementation and test status.
- Turns-origin assignments reconciled from worker finish reports: **31**; the full move list is in INTEGRATION_PROGRESS.json.
- Reported local interpretations/source conflicts: **11**; documented limitation records: **25**.

The strict normalized-move validator reports 673 unsupported by that legacy normalization path; this is distinct from move-engine runtime coverage. The move capability audit covers the full 673-row catalog with executable routes; Mind Blown and Plasma Fists are two unavailable learnset references outside those source rows. Registration and routing are not proof of complete behavior.

## Tests

| Check | Command | Result |
|---|---|---|
| TypeScript | npx tsc --noEmit --incremental false | PASS (exit 0) |
| Move aggregate | node scripts/test-move-automation.cjs | PASS 145/145: compiler, capability audit, 142 test files, smoke |
| Smoke | node scripts/move-sandbox.cjs --smoke 1,5,10,17 | PASS 2,508/2,508 execution attempts (627 per level); smoke only, not rules acceptance |
| Delegated/copy focused rerun | Instruct, Copycat/Mirror Move, Mimic, Nature Power/Sleep Talk, and final stateful suites | PASS; Instruct includes selected multi-target repeat and deterministic replay |
| Engine | node scripts/test-engine.mjs | PASS 14/14 suites |
| V2 / Phase 7 | all eight node scripts/test-phase-7*.cjs runners listed in JSON | PASS 8/8 runners, 106 assertions |
| Whitespace | git diff --check | PASS |
| Browser/manual acceptance | — | NOT RUN |
| Database/deployment | — | NOT RUN (excluded) |

The first aggregate run exposed three integration defects. Bide's turn-end cleanup helper was never called; two parity tests imported worker-local WORKER_QUEUE.json files excluded from the snapshots; and the smoke harness supplied an area point during Solar Beam's charge activation. These were fixed in this checkout. Focused reruns passed for Bide, both source-pinned parity suites, and the full smoke. The complete aggregate then passed.

## Turns assignment reconciliation

The finish reports identify **31** Turns-origin moves. Each row in INTEGRATION_PROGRESS.json contains the worker(s), named focused suites, current aggregate-run result, and documented limitations. Every cited suite was part of the 142 suites that passed. Delegated execution limits covered by this integration are resolved as described below. Separate limits include wild escape settlement and move-specific transfer semantics. Trainer-selected reserve switching for move effects is now implemented and verified locally. Trainer combat and shared initiative are excluded by the approved Pokémon-only combat and individual initiative scope.

## Remaining implementation queue

1. **Resolved for the assigned shared contracts.** A registry-based delegated dispatcher now routes Assist, Instruct, Copycat, Mirror Move, Nature Power, Sleep Talk, and Metronome through shared execution. Assist and Instruct forward area and selected-target choices, preserve the granted actor's PP, and account for the caller's action/bonus action once. Copycat and Mirror Move can start and release charged moves and execute delayed moves; copied charge slots are serialized and removed on release. Me First supports eligible damaging direct, area, and selected multi-projectile moves through the same dispatcher, with its reaction and PP charged once. Nested delegated recursion, unsupported plans, reactions, and Me First charging/delayed attacks remain guarded out by their move-specific rules. Mimic continues through its existing shared move resolver and validated temporary slot.
2. **Wild escape settlement implemented locally.** See the local ruling in `docs/GAME_RULES.md`: three accumulated team successes, one per Pokémon credit, action-costed escape command, Block/Pursuit departure reactions, and a non-victory terminal result. Successful Circle Throw/Dragon Tail displacement makes a wild target flee when it has no eligible reserve; Pursuit may react. `tests/wild-escape-settlement.test.cjs` covers threshold, interrupted and successful escape, forced-flee completion, reward exclusion and replay. The three-success threshold is an explicit project ruling because the local reference does not define one. Battle XP, prize money and victory-linked objectives remain gated to a side-0 victory.
3. **Resolved locally: trainer-selected reserve choice** for self-switch and forced-replacement move effects. V2 stores pending move replacement requests, validates same-team reserve choices, supports staying/canceling, and charges the move action and PP once. See the Reserve switching update below.
4. **Resolve reported move-specific behavior limits** in the JSON, including Baton Pass linked effects, Recycle non-berry consumables, Sketch exclusions, and Spectral Thief linked effects, after source semantics are determined.

Interpretations are explicit and do not claim exact handbook parity. Examples include Lunge's Bug/Water conflict, Roar of Time's conflicting header/description, entry-hazard range conflicts, Curse self-target/type wording, multi-caster Taunt, genderless Captivate eligibility, delayed Encore targeting, and Swords Dance release semantics. Per-move detail is in the machine-readable backlog. In-scope work remains, so no “all blockers resolved” claim is made.

## Delegated execution update

The Instruct repeat path no longer rejects all `targetIds` and `areaPoint` choices. It validates selected active targets, then dispatches the recorded move through the normal shared move executor as a granted action. This lets repeatable multi-projectile moves use fresh target selections without charging the target native PP or consuming a second action. `node tests/move-instruct.test.cjs` now covers a two-projectile Swift repeat, unchanged Swift PP, consumed Instruct action, and deterministic replay. Neighboring Copycat/Mirror Move, Mimic, Nature Power/Sleep Talk, and stateful move suites plus TypeScript and whitespace checks passed.

Manual acceptance checklist (not run): verify an Instruct user selects its ally and fresh valid projectile targets; confirm target PP stays unchanged, Instruct PP/action are spent once, initiative/reactions remain unchanged, and replay reproduces the same damage and move history.

## Shared delegated execution architecture update

- Added a common delegated move dispatch table for Assist, Instruct, Copycat, Mirror Move, Nature Power, Sleep Talk, and Metronome. Existing Mimic and Sketch flows continue through their established resolver/reaction contracts.
- Copycat and Mirror Move accept executable charged and delayed routes. A copied charge keeps a serializable unlimited temporary move slot through its release; the slot is removed after release. Regression coverage includes Solar Beam and Future Sight release, plus Doom Desire delayed scheduling and round-three resolution, with Copycat PP spent once.
- Me First now supports eligible damaging direct attacks, area attacks and selected multi-projectile attacks. It uses the shared executor and consumes its own reaction and PP once. Its move rule still excludes charging, delayed, repeated and recursive delegated actions.
- After You resume contexts now form a validated parent stack. Nested turns resume in LIFO order, restoring the interrupted actor's saved action, bonus action and movement state.
- Assist spends its bonus action once. Accepting the ally's granted action no longer spends the caller's action; the ally's selected move spends native PP once. Instruct keeps its action cost and does not spend the instructed Pokémon's native PP.
- Recursion is guarded by the delegated move registry, the copied-move history exclusion list, and rejection of nested temporary copy slots. Unsupported/reaction routes fail closed.

Verification after these changes: `npx tsc --noEmit --incremental false` passed; `node scripts/test-move-automation.cjs` passed **145/145** checks, including **142** move test files, compiler, capability audit and **2,508/2,508** smoke attempts; focused stateful, Instruct, copied-history and final-interaction suites passed (**14/14**, PASS, PASS, **24/24**); `git diff --check` passed. Results are also stored in INTEGRATION_PROGRESS.json.

Manual acceptance checklist (not run):

- [ ] Copy Solar Beam through Copycat, confirm one Copycat PP is spent, the copied slot remains through charge, then release and confirm the slot is removed without a second Copycat PP cost.
- [ ] Copy Future Sight through Copycat and verify the charge/release sequence and deterministic replay.
- [ ] Use Me First against Swift, confirm the copied projectiles target the source actor, then confirm the incoming move resolves and each move's PP is charged once.
- [ ] Nest two After You turns and verify each interrupted turn resumes in order with its saved resources.
- [ ] Accept and decline Assist; confirm its bonus action and PP are charged once, the caller's action remains available, and the ally spends PP only when the granted move executes.
- [ ] Repeat a multi-target move through Instruct and confirm the instructed Pokémon's native PP is unchanged and the caller spends one action and one Instruct PP.


## Trainer-selected reserve switching update

V2 now pauses after U-turn, Volt Switch, Parting Shot, Circle Throw, Dragon Tail, and other effects that produce the shared move-switch request. The encounter serializes the pending outgoing Pokémon and request kind. The owning player or authorized DM chooses an eligible healthy reserve on that team, or stays; invalid roster choices are rejected without mutating state. Move PP and action are charged by the original move exactly once, and the selected switch resolves its departure and entry reactions and initiative updates through the normal V2 paths. A fainted or otherwise ineligible outgoing Pokémon cannot be switched; requests without an eligible reserve retain the existing no-switch behavior.

`node tests/rf2b-v2-combat.test.cjs` passed, including selected reserve, invalid roster rejection, cancellation, PP/action accounting, serialized choice state, and deterministic replay. Independent verification found the authority test still expected an automatic recall; that assertion is now aligned with the V2 choice flow and explicitly selects one reserve while checking the other remains recalled. After that correction, `node scripts/test-move-automation.cjs` passed **145/145** checks, including 2,508/2,508 level smoke executions, and `node scripts/test-engine.mjs` passed **14/14** suites. `npx tsc --noEmit` and `git diff --check` passed. Browser/manual acceptance was not run.

Manual acceptance checklist (not run):

- [ ] Use U-turn or Volt Switch with two eligible reserves and choose each reserve; confirm exactly one move action and PP are spent.
- [ ] Use Parting Shot and confirm the selected replacement occurs after its effects resolve.
- [ ] Use Circle Throw or Dragon Tail and confirm the defending player selects a valid same-team reserve.
- [ ] Attempt an opponent's or fainted reserve and confirm the choice is rejected without state change.
- [ ] Choose Stay and confirm the move remains resolved while the switch is canceled.
- [ ] Replay the same command and selection and confirm identical encounter state, RNG and initiative.

## Encounter lifecycle validation

Local isolated regression on 2026-12-04 found no reproducible lifecycle defect and required no source change. The checkout was clean before validation. Passing checks:

| Check | Result |
|---|---|
| `node scripts/test-engine.mjs` | PASS, 14/14 engine/data suites, including deterministic replay, encounter transitions, combat and environment scenarios |
| `node scripts/test-phase-7a.cjs` | PASS, 21 lifecycle assertions |
| `node scripts/test-phase-7b.cjs` | PASS, 18 combat/history assertions |
| `node scripts/test-phase-7b-completion.cjs` | PASS, 14 command assertions |
| `node scripts/test-phase-7c2.cjs` | PASS, 13 assertions |
| `node scripts/test-phase-7d.cjs` | PASS, 6 assertions |
| `node tests/wild-escape-settlement.test.cjs` | PASS: escape threshold, interruption, forced flee, terminal outcome, reward exclusion and replay |
| `node tests/encounter-management.test.cjs` | PASS: identity/scope, role checks, stale versions and completion |
| `node tests/world-roster.test.cjs` | PASS: ownership, healthy filtering and travelling slots |
| `node tests/encounter-history.test.cjs <temporary compiled module>` | PASS, 8 assertions; compiled in `/tmp` following the documented invocation |
| `npx tsc --noEmit --incremental false` | PASS |

Database-backed RF.4 acceptance was not run. `tests/battle-xp.integration.cjs`, `tests/capture-inventory.integration.cjs`, and `tests/rf4b-progression.integration.cjs` require explicit opt-in and a loopback disposable PostgreSQL database named `rf4b`, preflighted as empty. No database URL or disposable target was established for this validation, so XP awards, leveling, evolution, capture inventory, persistent caught-Pokémon roster state, defeat/draw reward exclusion and transaction-level replay remain unverified in this run. Their integration assertions and intended fixtures are present in the named suites; this is an environment/acceptance gap, not a test failure.

RF.4B acceptance harness prepared at `tests/run-rf4b-acceptance.cjs`. It requires `RF4B_ACCEPTANCE_DISPOSABLE=true` plus `--run` and invokes the XP, capture-inventory, and ownership/progression suites sequentially, each against a newly provisioned container from `tests/run-health-disposable.cjs`; that provisioner binds only an ephemeral loopback port and stops its uniquely named container in `finally`. The suites' existing `RF4B_VERIFY_DISPOSABLE_DB=true` and empty `rf4b` campaign/session preflight remain in force. No fixture row cleanup is attempted against shared databases: all suite fixtures are confined to the container that is removed. Execution was blocked because Docker access is denied at `/var/run/docker.sock` (`permission denied`), and the local `postgres:17-alpine` image is not cached. Owner action needed: enable local Docker daemon access and make that image available, then run the documented opt-in command. Do not substitute an existing PostgreSQL target. The RF.4B suites were not run; this is not a test failure.

Manual acceptance still required: exercise saved encounter preparation and resume in the app; complete a battle through victory and verify results/history; check defeat, simultaneous-faint draw, live termination and wild escape produce their respective outcomes; in the isolated `rf4b` fixture verify victory XP allocation and level/evolution updates, failed and successful capture costs and roster persistence, and that non-victory outcomes grant no victory rewards; refresh results and revisit the journal to confirm reads do not grant rewards again; confirm campaign copies change while personal records remain unchanged. Browser and authenticated two-profile checks were not run here.

## RF.4B host acceptance follow-up (2026-12-04)

Supersedes the earlier environment blocker above. Host execution on OptiPlex succeeded at checkpoint c4f4f5285616d82388cf0631b284d25ad9f12a1c using the cached postgres:17-alpine image, CHROME_PATH=/snap/bin/chromium and a fresh private TMPDIR under the account home directory. Ran the documented opt-in RF.4B acceptance harness with three fresh loopback-only PostgreSQL containers. All three suites passed: battle XP (reserve weighting, reward transaction, progression/evolution and replay rejection); capture inventory (ownership, action/item consumption, successful roster capture, replay and result settlement); RF.4B baseline (77 authenticated assertions, ownership, onboarding, six slots, stale selection and concurrent launches). Two independent authenticated browser profiles and production/feature-flag/origin gates passed. Exit code 0; no matching disposable containers remained running. No production database was used. Broader manual gameplay and performance profiling remain separate acceptance work.


## Host browser and multiplayer acceptance follow-up (2026-12-04 EST)

Fixed V2 start authorization to enforce the two-player minimum only for multiplayer (lobby present); the solo flow remains valid. Expanded the V2 browser fixture to register and ready a distinct guest through engine authorization. Registered the real leave route in the RF3B disposable harness, rather than accepting the generic fallback response.

Host checks: complete combat-hud.browser.cjs exited 0 on Snap Chromium; focused RF2B V2, battle preparation, and berry-critical tests passed. Authenticated adventure-lobby.integration.cjs passed both solo and co-op against a fresh loopback-only postgres:17-alpine container with separate Chrome profiles, including leave/rejoin, readiness invalidation, stale/concurrent requests and host-only launch. No live database or campaign used. Browser coverage still does not independently establish all charge/release, delegated/delayed, multi-target and escape scenarios; these require targeted follow-up.
