# RF.2 Checkpoint B · Pokémon-only engine

## Summary and scope

The approved Checkpoint A contract and legacy fixture are committed as `2ba9724` on `feat/rf2-pokemon-only-combat`, based on stabilization commit `675a5fe`. RF.2B–D are available for engine and persistence review. RF.2E–G remain gated. The ordinary encounter POST still creates v1. HTTP combat, lifecycle, archive and detailed results reject a v2 or unsupported snapshot before legacy dispatch. No application path writes v2, and there is no database migration, backfill, inventory settlement or HUD change.

| Area | Implemented in Checkpoint B |
| --- | --- |
| Model and persistence | Immutable numeric `modelVersion: 2` in the engine snapshot, separate from integer mutation `version`. The decoder accepts verified v1 and v2 shapes, validates stored scope and revision when provided, and rejects malformed or mismatched tags. V2 has Pokémon-only tactical actors. Team labels and campaign character/member identity live in `teams`. Legacy actor IDs and frozen history stay with v1. `src/engine/core/combat-model.ts`, `src/engine/core/v2/types.ts`, `src/engine/core/v2/snapshot.ts`, `src/services/encounter-model.ts`. |
| Setup and ownership data | The engine registers allies through trusted campaign roster entries and assigns generated foes monotonic battle-local IDs. Allied team metadata cannot change owner during registration. Six selected travelling Pokémon per trainer, including reserves. Multiple active Pokémon and more than six on either side where legal. Optional encounter capacity and spawn-cell policies still apply. Pure readiness and public projections use team metadata and omit the RNG seed from the public state. Authenticated v2 command dispatch belongs to RF.2E. `src/engine/core/v2/combat.ts`, `src/engine/core/v2/placement.ts`, `src/engine/core/v2/views.ts`. |
| Initiative | Each initially deployed Pokémon rolls in stable ID order, ties break by stable ID, and its action, bonus action, movement and reaction state is independent. The round's chronological order and cursor are stored. A Pokémon rolls only on first entry. Entering or returning in combat sets eligibility to round + 1 and retains any previous initiative. Reactions stay unavailable until the actor's actual eligible turn. `src/engine/core/v2/turns.ts`. |
| Voluntary and additional deployment | A controlled eligible actor can switch in round one. It spends exactly one action, applies its end effects, and yields the outgoing tile to a same-team reserve if legal. HP, PP and lasting conditions survive recall. Additional deployment defaults off, uses an explicit spawn cell and costs the acting Pokémon one action. The actor keeps any other unspent resources. Setup policies freeze at launch. Bag access defaults disabled and cannot be enabled until authoritative inventory is supported. `src/engine/core/v2/combat.ts`, `src/engine/core/v2/placement.ts`. |
| Fainting and replacement | The engine evaluates all damage and retaliation before recomputing viable sides. Free replacement prefers the vacated legal tile. Otherwise an eligible submitted position is required for manual play. The automated resolver chooses the first eligible coordinate in stable order. Blocked choices stay pending and other eligible turns can continue. When a choice is placeable at a turn boundary, the scheduler waits for a resolution. An explicit decline releases the pending choice and can resolve defeat. The controller and authorized DM checks for these commands remain RF.2E work. `src/engine/core/v2/turns.ts`, `src/engine/core/v2/combat.ts`. |
| Shared mechanics and legacy guard | V2 reuses existing Pokémon move, PP, damage, cover, movement, dice, status and terrain effects. Shared helpers retain v1 completion behavior by default. V2 owns round progression and terminal evaluation. Existing encounter routes continue using v1 with fail-closed checks against incompatible snapshots. The archive stays outside the engine state model. `src/engine/core/battle.ts`, `src/engine/core/battle-completion.ts`, `src/engine/core/tactical-prototype.ts`, `src/services/persistent-combat.ts`, `src/services/persistent-encounters.ts`, `src/pages/api/campaigns/[id]/history.ts`. |

The legacy fixture still shows B04: a free replacement inherits its slot and can act in the same round. That behavior is preserved for v1. B03 human reaction handoff and controller continuity, and B05 campaign-start tracking, remain open.

## Before and after excerpts

From the deterministic v2 round-one switch fixture after a start with physical faces 20 and 1:

```json
{"modelVersion":2,"version":4,"round":1,"turn":{"slotIndex":0,"resources":{"actionAvailable":true,"bonusActionAvailable":true}}}
{"expectedVersion":4,"command":{"action":"switch","actorId":"a","incomingId":"b"},"faces":[19]}
{"modelVersion":2,"version":5,"round":1,"turn":{"slotIndex":1,"resources":{"actionAvailable":true,"bonusActionAvailable":true}},"reactionAvailable":{"a":false,"b":false,"generated-1-0":true}}
{"entries":[{"actorId":"b","initiative":19,"eligibleRound":2,"rolled":true,"position":{"x":0,"y":0,"elevation":0}}]}
```

After the command, slot 1 belongs to the opponent. The outgoing action and turn are closed. Pokémon b is deployed but its turn and reaction wait. Repeating expectedVersion 4 is rejected. A pending physical roll raises a prompt without committing a command. The example shows internal engine input and output. Current public routes reject v2 writes.

## Verification and migration evidence

| Command | Result |
| --- | --- |
| `npx --no-install tsc --noEmit --incremental false` | Exit 0. |
| `node scripts/test-engine.mjs` | Exit 0, all 14 engine/data suites, including 34 environment scenarios. |
| `node scripts/test-phase-7a.cjs`, `node scripts/test-phase-7b.cjs`, `node scripts/test-phase-7b-completion.cjs`, `node scripts/test-phase-7c2.cjs`, `node scripts/test-phase-7d.cjs`, `node scripts/test-phase-7e-a.cjs`, `node scripts/test-phase-7e-a1.cjs`, `node scripts/test-phase-7e-a2.cjs` | Each exit 0, 106 total assertions. |
| `node tests/campaign-adventure.test.cjs`, `node tests/battle-preparation.test.cjs`, `node tests/encounter-management.test.cjs`, `node tests/battle-results.test.cjs`, `node tests/collection-sheet.test.cjs`, `node tests/combat-target-memory.test.cjs`, `node tests/saved-battle-entry.test.cjs`, `node tests/rf2a-legacy-compatibility.test.cjs`, `node tests/rf2b-v2-combat.test.cjs` | Each exit 0. Coverage includes legacy safeguards, Pokémon-only construction, seven allies and foes, ties, round order, stale and spent-action rejection, switch and replace, terrain and reactions, hybrid replay, AI, PP comparison, simultaneous fainting, and strict state round trips. |
| `node tests/combat-hud.browser.cjs`, `node tests/encounter-management.browser.cjs`, `node tests/battlefield-editor.browser.cjs`, `node tests/battle-results.browser.cjs` | Each exit 0. Existing v1 browser fixtures. |
| `node tests/rf2b-v2-combat.test.cjs` with `RF2B_VERIFY_DISPOSABLE_DB=true` and `RF2B_DATABASE_URL` pointing to an isolated loopback database named `rf2b` | Exit 0. Real PostgreSQL JSONB round-trip, v1 snapshot equality, stale predicate, event ordering and rollback. |
| `node tests/invitation-dev-login.integration.cjs` with `RF11_VERIFY_LOCAL_DB=true` and disposable `DATABASE_URL` and `NEXTAUTH_SECRET` | Exit 0. Two authenticated Chrome profiles kept their distinct v1 sessions and registered owned Pokémon. Cross-owner attempts and disabled dev login were rejected. The rollback left one seeded user and no sessions, campaigns or encounters. |
| `node scripts/audit-game-data.mjs public/data --strict` | Exit 1 with the same 36 baseline findings. |
| `git diff --check`, `git diff --cached --check` | Exit 0. New files checked separately. |

Disposable storage verification used PostgreSQL 17 with the existing three Drizzle SQL files and six phase SQL files in Checkpoint A order. The fixture stored v1 and v2 side by side, wrote two test revisions with ordered event rows inside a transaction, and demonstrated the stale update changed zero rows. The legacy snapshot JSONB value was unchanged. The rollback produced zero fixture users, campaigns, encounters or events. The container was removed. This was a storage-level test, not a v2 HTTP writer or authenticated v2 browser workflow. There are no application schema changes to apply or roll back.

## Review checklist

- Confirm v2 is engine-only at this gate and ordinary saved creation still uses v1.
- Verify the v1 trainer slot, history and positive legacy route fixture still pass.
- Review the turn and replacement policy when every legal placement is blocked. A blocked side remains pending, another actor can move to free a cell, and decline can resolve an otherwise unplaceable choice.
- Review the bag limitation and current shared action support. The model manages separate bonus-action budgets without introducing unsupported moves or inventory settlement.
- Approve RF.2E–G separately to implement and test authenticated authorization, UI and results readers. Confirm controller-based replacement authority and reaction handoff before public activation. Full Discord OAuth and authenticated v2 integration were not exercised at this checkpoint.
