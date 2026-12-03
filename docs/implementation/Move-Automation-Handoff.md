# Pokémon move automation handoff

Continue the approved effort to implement and verify all 673 moves from the original Pokémon 5e Gen I–VII Player Handbook. Keep milestones local. The user authorized verified commits and prohibited pushes, deployments, and production changes. Start with `git status --short` and keep existing work. [Repository instructions](../../AGENTS.md) · [Original handbook](https://ru.scribd.com/document/499175611/Pokemon-5e-PHB-Gen-I-VII)

## Original handoff baseline

The original handoff recorded `530fb79` on `feat/2d-rpg-overhaul`. That milestone passed the capability staleness check, 26 move checks, 14 engine suites, the V2 combat regression, 21 Phase 7a assertions, TypeScript, and `git diff --check`.

- The live catalog contains **372 executable moves out of 673**, or **55.3%**, with **301 pending**. Starter coverage is **72 of 84**, with 12 pending.
- The parity ledger has **8 individually verified original-handbook moves** in Pokémon-only combat. The previous 364 are executable and covered by automated checks, with individual parity review outstanding.
- Mind Blown and Plasma Fists are references without definitions in this catalog. They are separate from the total of 673.
- The completed reaction batch covers Baby-Doll Eyes and Noble Roar. It added versioned pending decisions for saved encounters, ownership checks, local sandbox choices, deterministic physical-dice replay, and opportunity-attack coverage.
- Automated checks do not include browser interaction or database-backed reaction persistence. Legacy saved V1 does not have the durable response UI. The local sandbox uses shared battle mechanics.
- No migrations, commits against other branches, deployment, push, or production modifications are required.

[Coverage audit](move-automation-audit.json) · [Capability audit by move](move-capability-audit.json) · [Handbook parity ledger](verified-handbook-moves.json) · [Milestone decisions and acceptance](Move-Automation-Roadmap.md)

## Current reaction milestones

Lucky Chant and Withdraw use a shared window after the attack roll and before damage. Baneful Bunker and Spiky Shield use the existing targeting and confirmed-hit windows for damage prevention and retaliation. King's Shield needs ongoing protection through turn start and across damage paths.

Draco Meteor, Fleur Cannon, Overheat and Psycho Boost share a one-use penalty on the caster's next offensive move. Leaf Tornado, Mud Bomb and Night Daze apply that penalty to the target through natural-roll thresholds or a failed CON save. Play Nice has a separate next-turn duration and grants save advantage to its original user. The latest audit reports 388 executable moves, 285 pending and 24 individually verified.

Assurance, Avalanche and Payback use shared round and turn damage history. Opportunity attacks and attributed rulings use the actual damage source; unattributed damage still counts for Assurance. Fire Pledge, Grass Pledge and Water Pledge use a successful different Pledge from an ally in the same round to guarantee a hit against the follow-up's selected target. Stomping Tantrum uses the last attack result to double its damage dice after a miss.

## Resume point

The recovered Pledge/Stomping Tantrum milestone is c7fa3df (35/35 move checks). Brick Break/Feint shield interactions are committed as dd399f6 (36/36 move checks). Both also passed all 14 engine suites, V2 combat, 21 lifecycle assertions, TypeScript and diff check. The formula-damage batch adds Seismic Toss and Night Shade, and individually checks the already-executable Sonic Boom. The full checkpoint passed 37/37 move checks, 14/14 engine suites, V2 combat, 21 lifecycle assertions, TypeScript, and git diff --check. Coverage is **398 of 673 executable (59.1%)**, **275 pending**, **36 individually verified**, and **362 executable awaiting individual review**. Browser and database-backed acceptance remain unverified. The original untracked shortcut stays in the checkout.

Seismic Toss uses the target level as flat Fighting damage, doubled on a confirmed critical (natural 19 or 20 before other critical-range effects), with no damage dice, MOVE, or STAB added. Night Shade rolls Ghost damage dice plus the user level instead of MOVE; ordinary STAB and other rolled-damage adjustments still apply under the project interpretation. The original Gen I-VII handbook completes its truncated local level-17 text with 4d4 plus user level. The hash-pinned compiler records the reconciled tier without silently rewriting raw catalog data. Sonic Boom uses 20 flat Normal damage or 10 on successful CON saves, then normal type and defense adjustments, within the existing 20-foot grid-circle convention. See the formula-damage checklist in the roadmap.

Next: review the current capability audit and choose a reusable family. King's Shield remains pending because ongoing protection needs turn-boundary and multiple damage-path handling. Other candidates include the Foresight/Odor Sleuth/Miracle Eye immunity family; the old draft needs the review described below. Verify the complete original description and add boundary tests before marking any candidate executable.

Reflect and Light Screen add a before-damage stage using the existing pending command envelope. Their focused suite checks hit, miss, immunity, critical hits, multi-hit, save-based areas, PP, authorization, temporary HP and physical dice replay. The latest audit reports 374 executable moves, 299 pending, 73 of 84 starter moves and 10 individually verified moves.

Protect and Detect add a target-or-save stage for targeted moves, area saves and riders, and harmful saves from ongoing or reactive moves. Endure shares the before-damage stage and offers a reaction on a hit that would otherwise consume both HP pools. All three track a first automatic success and subsequent attempts requiring a natural 16–20. The latest audit reports 377 executable moves, 296 pending, and 13 individually verified moves.

Reaction hooks live in `src/engine/core/move-reactions.ts` and are integrated in `src/engine/core/battle.ts`. The saved V2 envelope lives in `src/engine/core/v2/combat.ts`, `types.ts`, `snapshot.ts`, and `access.ts`. The local selector and persistent prompt UI are in `src/components/campaign/BattleArena.tsx`. The existing tests include decline, authorization, action and PP accounting, replay across a physical dice prefix, and opportunity attacks.

An earlier unverified Foresight, Odor Sleuth, and Miracle Eye implementation was set aside before the workflow audit. The Windows handoff extras contain its patch and module in the sibling `PokemonDND-2D-Handoff-Extras` directory. Review the implementation against the current engine and complete handbook descriptions before reusing it. Those three moves remain pending.

The saved patch fails its apply check on the current battle and AI files. Before adapting it, verify that removing a type immunity still uses the target's other type for resistance or vulnerability. The draft hard-codes a second type chart. The AC reset only inspects individual modifiers, so review how it should handle incoming Barrier bonuses and mixed effects that grant AC alongside other benefits. Verify when Foresight is consumed on misses and area moves, and how Odor Sleuth's concentration and range behave if its chosen target leaves combat.

## Verification workflow

Use the complete-description grammar where it can reject every unknown rider. Combine small reusable effects and keep support for old saves. The component counts in the capability audit are candidates, so read the full description before claiming an unlock. Keep source hashes and verification evidence current. Add data-driven sandbox tests for applicable hits, misses, saves, timing, expiry, immunity, PP, level tiers, and replay.

```sh
git status --short
node scripts/compile-handbook-moves.cjs --write
node tests/move-coverage.test.cjs --audit
node scripts/compile-handbook-moves.cjs --report
node scripts/audit-move-capabilities.cjs --write
node scripts/test-move-automation.cjs
node scripts/test-engine.mjs
node tests/rf2b-v2-combat.test.cjs
node scripts/test-phase-7a.cjs
npx --no-install tsc --noEmit --incremental false
git diff --check
```

Report each move in a verified batch with its mechanic, test result, executable total, remaining count, and percentage. Report the next capability and disclose the narrower original-handbook verification count. Continue immediately after the report. On Windows, request tool approval for local Git writes when the sandbox protects the checkout's Git metadata.
