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

Lucky Chant and Withdraw use a shared window after the attack roll and before damage. Baneful Bunker and Spiky Shield use the existing targeting and confirmed-hit windows for damage prevention and retaliation. King's Shield and Quick Guard now extend damage-only reactions.

Draco Meteor, Fleur Cannon, Overheat and Psycho Boost share a one-use penalty on the caster's next offensive move. Leaf Tornado, Mud Bomb and Night Daze apply that penalty to the target through natural-roll thresholds or a failed CON save. Play Nice has a separate next-turn duration and grants save advantage to its original user. The latest audit reports 388 executable moves, 285 pending and 24 individually verified.

Assurance, Avalanche and Payback use shared round and turn damage history. Opportunity attacks and attributed rulings use the actual damage source; unattributed damage still counts for Assurance. Fire Pledge, Grass Pledge and Water Pledge use a successful different Pledge from an ally in the same round to guarantee a hit against the follow-up's selected target. Stomping Tantrum uses the last attack result to double its damage dice after a miss.

## Resume point

The recovered Pledge/Stomping Tantrum milestone is c7fa3df (35/35 move checks). Brick Break/Feint shield interactions are committed as dd399f6 (36/36 move checks). Both also passed all 14 engine suites, V2 combat, 21 lifecycle assertions, TypeScript and diff check. The formula-damage batch adds Seismic Toss and Night Shade, and individually checks the already-executable Sonic Boom. The full checkpoint passed 37/37 move checks, 14/14 engine suites, V2 combat, 21 lifecycle assertions, TypeScript, and git diff --check. Coverage is **398 of 673 executable (59.1%)**, **275 pending**, **36 individually verified**, and **362 executable awaiting individual review**. Browser and database-backed acceptance remain unverified. The original untracked shortcut stays in the checkout.

Seismic Toss uses the target level as flat Fighting damage, doubled on a confirmed critical (natural 19 or 20 before other critical-range effects), with no damage dice, MOVE, or STAB added. Night Shade rolls Ghost damage dice plus the user level instead of MOVE; ordinary STAB and other rolled-damage adjustments still apply under the project interpretation. The original Gen I-VII handbook completes its truncated local level-17 text with 4d4 plus user level. The hash-pinned compiler records the reconciled tier without silently rewriting raw catalog data. Sonic Boom uses 20 flat Normal damage or 10 on successful CON saves, then normal type and defense adjustments, within the existing 20-foot grid-circle convention. See the formula-damage checklist in the roadmap.

## Opening and persistent shield checkpoint

King's Shield and Quick Guard extend the before-attack-roll window. King's Shield succeeds automatically on its first attempt, and on natural 16-20 thereafter. It prevents damage from the triggering attack and later damaging moves until the beginning of the user's next turn; the existing expiry/recall machinery removes the temporary shield. Damage-only protection does not cancel status riders, existing status ticks, recoil, environmental damage, passive ability damage or manual rulings. Brick Break bypasses damage-reducing shields under the previous project ruling. Quick Guard can defend self or an ally within 30 feet, only on the first turn of the encounter, for the selected attack including its multiple strikes. V2 otherwise grants no reactions before a Pokemon's first turn, so Quick Guard has a narrow early-use exception: it spends PP, marks the one opening use, and does not create a general reaction budget. No other early reactions are enabled. These are explicit project interpretations. Source: original Gen I-VII handbook, https://anyflip.com/xubin/aica/basic/51-100 and https://www.scribd.com/document/499175611/Pokemon-5e-PHB-Gen-I-VII . Full checkpoint: 38/38 move checks, 14/14 engine suites, V2 combat, 21 lifecycle assertions, TypeScript and git diff --check passed. Coverage: **400/673 (59.4%)**, **273 pending**, **38 individually verified**, **362 executable awaiting individual review**. Browser and database-backed acceptance still pending.

## PP and next-turn reaction checkpoint

Spite and Torment share the confirmed-hit reaction window and a 30-foot attacker range. Both consume the defender reaction and PP and use an attacker WIS save against the defender Move DC. Spite subtracts an additional d4/d6/d8/d10 PP by defender level, clamped at zero, after the initiating move PP debit; no offer if PP tracking is off, the move is unlimited, or no PP remains. Torment restricts the triggering move only during the attacker next own turn; other moves remain usable and the restriction expires at that turn end. Existing choice UI and deterministic replay apply. The shared save uses the existing recommended move power (highest permitted modifier). This is a project interpretation of the complete local Gen I-VII move descriptions. The current attack finishes even if Spite depletes its PP. Recalling uses existing temporary-effect cleanup. Full checkpoint: 39/39 move checks, 14/14 engine suites, V2 combat, 21 lifecycle assertions, TypeScript and git diff --check passed. Coverage: **402/673 executable (59.7%)**, **271 pending**, **40 individually verified**, **362 executable awaiting individual review**. Browser and database-backed acceptance remain unverified.

## Immunity and armor reset checkpoint

Foresight is a bonus action that applies once to the next activated Normal/Fighting/Ghost move (including misses, avoidance, area targets and the recurring Uproar instance), preserving secondary resistance or weakness. Odor Sleuth starts ten-round concentration, ends existing AC-raising moves on the selected target and blocks new AC-raising moves, including Withdraw; immunity bypass applies to the caster against creatures within 30 feet. Miracle Eye forces a WIS save; failure resets existing AC contributions, including penalties, and removes native immunities of Dark/Ghost targets for ten rounds. Single-type references from the local handbook catalog reconstruct the nonzero type factors, retaining the engine nonstacking scale. Interpretations: Miracle Eye removes all native type immunities of an eligible dual-type target (not ability immunities), suppresses incoming Barrier bonuses for its duration, preserves other parts of mixed buffs but ends the paired Power Trick swap; later ordinary AC boosts are permitted. Odor Sleuth ends entire AC-boosting effects, blocks Acupressure as potentially AC-raising, allows non-AC Bulk Up/Power Trick choices, and ends concentration when its chosen target leaves combat. Status effects and ability-only damage follow existing independent rules. AI attack scoring recognizes the overrides; automated choice of the new support moves is not added. Source: complete local Gen I-VII catalog descriptions. Full checkpoint: 40/40 move checks, 14/14 engine suites, V2 combat, 21 lifecycle assertions, TypeScript and git diff --check passed. Coverage: **405/673 executable (60.2%)**, **268 pending**, **43 individually verified**, **362 executable awaiting individual review**. Browser and database-backed acceptance remain unverified.

## Guaranteed attack and allied save checkpoint

Lock-On (60 ft) and Mind Reader (self) prepare a single guaranteed rolled attack during the user next own turn, retaining natural-roll critical thresholds and high-roll riders. Lock-On binds the chosen target, whereas Mind Reader does not. A same-turn bonus action, off-turn reaction, automatic hit, continuation, save-only move or excluded one-shot attack does not consume the preparation; the first eligible actual roll consumes it even on a natural 1, and unused preparation expires at the end of the next own turn. The two effects replace rather than stack. Withdraw cannot turn a guaranteed hit into a miss; full move avoidance and damage/critical reactions remain separate. Aromatic Mist grants the caster and active allies within 5 ft at activation a d4 saving-throw bonus, increasing to d6 at caster level 10, lasting ten rounds; the strongest overlapping bonus applies automatically through the shared save system and remains on recipients if they move out of range. These target binding, timing, optional-bonus automation and nonstacking choices are documented project interpretations of the complete local Gen I-VII move descriptions. Full checkpoint: 41/41 move checks, 14/14 engine suites, V2 combat, 21 lifecycle assertions, TypeScript and git diff --check passed. Coverage: **408/673 executable (60.6%)**, **265 pending**, **46 individually verified**, **362 executable awaiting individual review**. Browser and database-backed acceptance, and proactive AI choice of these support moves, remain unverified.

## MoveManager refactor checkpoint

Refactored the verified 04896c5 milestone without adding moves. All 408 registered moves route through the central manager; direct, area, status and support resolution are separate, while reaction execution retains its authorized shared windows. Nine bespoke support moves have individual modules. The public battle exports remain compatible; shared compiled definitions are retained instead of duplicating ordinary moves. The isolated before/after comparison matched all 4,761 full deterministic command responses and metadata scenarios with zero mismatches. Full regression passed: 42/42 move checks, 14/14 engine suites, V2 combat, 21 lifecycle assertions and TypeScript. See [MoveManager architecture and extension workflow](MoveManager-Architecture.md) for extension steps and manual acceptance.

## HP assignment checkpoint

Pain Split and Endeavor are independent support definitions using the shared support-save mechanic. Pain Split assigns both current HP values to the floored average, independently capped at each maximum, on failed CON save. Endeavor is unavailable in round one and reduces target current HP to the user current HP on failed WIS save, never healing a weaker target. Both cost one action and one PP, use 30-foot target range and the shared target-avoidance gate, and preserve temporary HP. Direct HP assignment is not treated as damage or ordinary healing: no type multiplier, damage-reduction shield, damage-history, concentration-damage check or healing bonus applies. These integer-rounding and HP assignment choices are project interpretations of the complete local Gen I-VII handbook descriptions. Full checkpoint passed: 43/43 move checks, 14/14 engine suites, V2 combat, 21 lifecycle assertions, TypeScript, diff check and 4,761 existing deterministic parity cases with zero changes (24 additional cases). Coverage: 410/673 executable (60.9%), 263 pending, 48 individually verified, 362 executable awaiting individual review. Browser and database-backed acceptance remain unverified.

Next: prioritize shared mechanics and remaining starter moves; use individual support definitions for bespoke effects, retain compiled rules for ordinary attacks and confirm complete handbook descriptions before extending coverage.

Reflect and Light Screen add a before-damage stage using the existing pending command envelope. Their focused suite checks hit, miss, immunity, critical hits, multi-hit, save-based areas, PP, authorization, temporary HP and physical dice replay. The latest audit reports 374 executable moves, 299 pending, 73 of 84 starter moves and 10 individually verified moves.

Protect and Detect add a target-or-save stage for targeted moves, area saves and riders, and harmful saves from ongoing or reactive moves. Endure shares the before-damage stage and offers a reaction on a hit that would otherwise consume both HP pools. All three track a first automatic success and subsequent attempts requiring a natural 16–20. The latest audit reports 377 executable moves, 296 pending, and 13 individually verified moves.

Reaction hooks live in `src/engine/core/move-reactions.ts` and are integrated in `src/engine/core/battle.ts`. The saved V2 envelope lives in `src/engine/core/v2/combat.ts`, `types.ts`, `snapshot.ts`, and `access.ts`. The local selector and persistent prompt UI are in `src/components/campaign/BattleArena.tsx`. The existing tests include decline, authorization, action and PP accounting, replay across a physical dice prefix, and opportunity attacks.

An earlier unverified Foresight, Odor Sleuth, and Miracle Eye implementation was set aside before the workflow audit. The Windows handoff extras contain its patch and module in the sibling `PokemonDND-2D-Handoff-Extras` directory. Review the implementation against the current engine and complete handbook descriptions before reusing it. Those three moves have now been implemented using the revised approach above.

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
