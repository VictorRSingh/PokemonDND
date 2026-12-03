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

## Resume with the pre-faint reaction window

Reflect and Light Screen add a before-damage stage using the existing pending command envelope. Their focused suite checks hit, miss, immunity, critical hits, multi-hit, save-based areas, PP, authorization, temporary HP and physical dice replay. The latest audit reports 374 executable moves, 299 pending, 73 of 84 starter moves and 10 individually verified moves.

Protect and Detect add a target-or-save stage for targeted moves, area saves and riders, and harmful saves from ongoing or reactive moves. The latest audit reports 376 executable moves, 297 pending, and 12 individually verified moves. Endure is next. It needs the pre-faint HP threshold and encounter-wide repeat-use checking. It also uses an automatic first success and a later d20 threshold. Verify the exact handbook wording before sharing these rules.

Reaction hooks live in `src/engine/core/move-reactions.ts` and are integrated in `src/engine/core/battle.ts`. The saved V2 envelope lives in `src/engine/core/v2/combat.ts`, `types.ts`, `snapshot.ts`, and `access.ts`. The local selector and persistent prompt UI are in `src/components/campaign/BattleArena.tsx`. The existing tests include decline, authorization, action and PP accounting, replay across a physical dice prefix, and opportunity attacks.

An earlier unverified Foresight, Odor Sleuth, and Miracle Eye implementation was set aside before the workflow audit. If the local temporary workspace is still present, its patch and new module are under `/tmp/pokemondnd-immunity-in-progress/`. Review them against the new capability plan and current code before reusing them. They were not counted or committed.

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

Report each move in a verified batch with its mechanic, test result, executable total, remaining count, and percentage. Report the next capability and disclose the narrower original-handbook verification count. Continue immediately after the report. For local milestone commits, automatic approval review has allowed Git writes to the linked worktree metadata under `/home/victor/Apps/PokemonDND/.git`.
