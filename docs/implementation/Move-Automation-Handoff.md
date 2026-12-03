# Pokémon move automation handoff

Continue the approved effort to implement and verify all 673 moves from the original Pokémon 5e Gen I–VII Player Handbook. Keep milestones local. The user authorized verified commits and prohibited pushes, deployments, and production changes. Start with `git status --short` and keep existing work. [Repository instructions](../../AGENTS.md) · [Original handbook](https://ru.scribd.com/document/499175611/Pokemon-5e-PHB-Gen-I-VII)

## Baseline

The final code milestone is `530fb79` on `feat/2d-rpg-overhaul`. The capability audit passes its staleness check. The milestone passed 26 move checks, 14 engine suites, the V2 combat regression, 21 Phase 7a assertions, TypeScript, and `git diff --check`.

- The live catalog contains **372 executable moves out of 673**, or **55.3%**, with **301 pending**. Starter coverage is **72 of 84**, with 12 pending.
- The parity ledger has **8 individually verified original-handbook moves** in Pokémon-only combat. The previous 364 are executable and covered by automated checks, with individual parity review outstanding.
- Mind Blown and Plasma Fists are references without definitions in this catalog. They are separate from the total of 673.
- The completed reaction batch covers Baby-Doll Eyes and Noble Roar. It added versioned pending decisions for saved encounters, ownership checks, local sandbox choices, deterministic physical-dice replay, and opportunity-attack coverage.
- Automated checks do not include browser interaction or database-backed reaction persistence. Legacy saved V1 does not have the durable response UI. The local sandbox uses shared battle mechanics.
- No migrations, commits against other branches, deployment, push, or production modifications are required.

[Coverage audit](move-automation-audit.json) · [Capability audit by move](move-capability-audit.json) · [Handbook parity ledger](verified-handbook-moves.json) · [Milestone decisions and acceptance](Move-Automation-Roadmap.md)

## Resume with the damage reaction window

The capability audit ranks reaction timing first, with 47 pending references and 16 possible single-dependency candidates. No damage-reaction changes were started after the before-roll milestone. Start with Reflect and Light Screen. The original handbook halves damage from melee and ranged attacks respectively. Reuse the existing pending command envelope and authorized controller response. Add a stage immediately before HP or temporary-HP mutation. Decide whether a particular reaction needs the rolled result visible before the choice, and preserve physical dice replay. Separate hit, miss, zero damage, critical, multi-hit, typed defenses, and save-based area behavior. Keep damage changes in the shared engine and reserve manual judgments for rules that need them.

After that stage is verified, use it for the next related rules where the original text fits. Protect and Detect also need a target-or-save stage, including area saves and effects beyond damage. Endure needs the pre-faint HP threshold and encounter-wide repeat-use checking. Both families use an automatic first success and a later d20 threshold. Verify the exact handbook wording before sharing these rules.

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
