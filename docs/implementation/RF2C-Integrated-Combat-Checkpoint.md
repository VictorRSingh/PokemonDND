# RF.2 Checkpoint C · Persistent Pokémon-only combat

RF.2E–G passed automated verification. The owner confirmed final manual acceptance in genuine v2 solo and multiplayer battles and approved Pokémon-only combat for every new persistent encounter. Ordinary creation now writes model 2 under the existing campaign authorization. Explicit saved reads and commands continue dispatching on the stored encounter model.

## Implementation and evidence

| Package | Changes and source references |
| --- | --- |
| RF.2E · Authorization | `src/services/encounter-model.ts:23` validates immutable model, campaign and encounter IDs, lifecycle status, revision and v2 lobby consistency. `src/services/persistent-combat.ts:26` locks campaign before encounter, reads the active principal under the lock, checks the expected revision, and records accepted state, dice and entry events together. `src/engine/core/v2/access.ts:15` checks Pokémon roster/team control, readiness, opponent and GM permissions, and rejects trainer tactics. The engine checks the acting Pokémon's turn, available action, same-team reserves, capacity, tiles and frozen policies. A physical-roll prompt leaves the revision and event sequence unchanged. |
| RF.2F · Preparation and battle | `src/lib/saved-battle.ts:48` validates the public v2 snapshot and keeps it separate from the shared HUD view. `src/components/campaign/V2Preparation.tsx:18` groups active and reserve selections by trainer, shows readiness, and provides placement and policy controls. `src/components/campaign/V2Deployment.tsx:22,63` exposes free replacement, blocked placement, paid switch and additional deployment. Saved v2 uses individual Pokémon turns, with trainer identity shown as ownership metadata. V1 and standalone Sandbox use their existing paths. |
| RF.2G · Readers and creation | `src/services/persistent-encounters.ts:17,45,54,79,101` integrates both models across creation, exact-ID reads, lifecycle, archive and overview. `src/services/persistent-history.ts:7` records v2 team attribution on completion and retains the v1 summary format. `src/pages/api/campaigns/[id]/history.ts:17` returns ordered history and a public snapshot. The ordinary encounter POST creates model 2 for authorized users. The API schema rejects client-supplied model overrides. |

### Modified systems

- The encounter collection and detail APIs validate creation intent, model-specific commands and payload bounds. The services scope records to active membership, resolve the actor controller from server data, require readiness and manager launch permissions, and check the revision inside the transaction. The versioned engine enforces action and placement rules. A human or assisted GM needs explicit, logged override to act for another trainer or adjudicate manual reactions. Automated opponents use the rule-based server planner. V1 authorization and gameplay remain on the legacy path. See `src/pages/api/campaigns/[id]/encounters/[encounterId].ts:9` and `src/engine/core/v2/access.ts:15`.
- The battle page uses the validated saved model for setup and HUD selection. V2 shows each trainer's selected team, Pokémon-only tokens and initiative, active and reserve controls, owner labels, turn eligibility, pending placement and entry rounds. Additional deployment uses configured spawn tiles and costs the acting Pokémon's action. Bag access displays its disabled state. The shared battlefield, dice and move presentation remain in use. See `src/pages/campaigns/[id]/battle.tsx:155` and `src/components/campaign/V2Deployment.tsx:63`.
- The collection overview, GM preview, lifecycle and archive routes, and detailed battle results read both models. V2 history retains team attribution and entry events alongside the existing ordered log. Public snapshots omit the RNG seed. See `src/services/persistent-encounters.ts:45`, `src/services/persistent-history.ts:7` and `src/components/campaign/BattleResults.tsx`.

## Reported trainer token and initiative

A read-only query checked the three exact encounter IDs in the local solo campaign named “V2 Solo Encounter.”

| Encounter | Persisted model and observed state |
| --- | --- |
| `2a002eae-9e92-4468-a54f-beb9d2075036` | Legacy v1. No model tag. Shared initiative, one trainer actor and a two-actor slot. Completed at revision 7 at follow-up. |
| `438d02f7-39c1-41a9-b1da-4e7dce8668dd` | Legacy v1. No model tag. Setup at revision 3 with one trainer and two Pokémon. This is the preparation screenshot from the headquarters creation path. |
| `b859816d-981d-4aaf-b735-5cef8fe390e1` | V2 in both the JSONB snapshot and the creation event. Completed at revision 7, individual initiative, zero trainer actors, two Pokémon and one actor per slot. This is the battle in the owner's successful follow-up screenshot. |

The trainer token and shared initiative came from v1 snapshots and are expected for those records. The v2 snapshot validator rejects trainer actors and requires single-Pokémon initiative slots. The read-only verification left all three records intact. See `src/engine/core/combat-model.ts:4` and `src/engine/core/v2/snapshot.ts:89,108`.

## Ordinary creation and model verification

1. Sign in to an active campaign with encounter creation permission. Use **Create New Encounter → Create encounter** from Headquarters, Battle encounters or GM Center. All three call the ordinary encounter collection POST. No development opt-in or model selector is required.
2. In DevTools **Network**, inspect `state.modelVersion: 2` in the POST response or the exact-ID GET at `/api/campaigns/<campaignId>/encounters/<encounterId>`. Creation also records model 2 in the initial saved event. The top-level `version` is the optimistic revision.
3. For multiplayer, invite the second player, open the same encounter from an independent session, and have each enrolled team select Pokémon and ready up. A campaign owner or authorized GM launches the battle.

The server chooses model 2 after its campaign status and creation permission checks. The retired development flag and query parameter have no role in creation. The old trainer issue and v2 discoverability gap are resolved for new encounters through a single ordinary flow. Existing v1 fixtures or saved records can serve as legacy controls. See `src/services/persistent-encounters.ts:16`, `src/components/campaign/NextAdventureCard.tsx:66`, `src/pages/campaigns/[id]/gm.tsx:118` and `src/pages/campaigns/[id]/encounters/index.tsx:87`.

## Authenticated and browser verification

For authenticated testing, two separate Chrome profiles submitted requests to the real NextAuth-backed API handlers using independent sessions and PostgreSQL transactions. The owner used a fixture-created DB session. Test Trainer used the actual development sign-in form. A third profile signed in as Test Trainer to recover a pending replacement. The separate HUD suite uses browser fixtures. Owner manual application acceptance passed as reported. Full Discord OAuth was outside the automated run.

- **Solo** used a real database-backed session to register two active Pokémon in legal setup positions and select a reserve, launch with independent initiative, switch during round one, confirm next-round entry and reaction locking, exercise automated opponent dispatch, pause and resume, and read completed v2 history. A v1 control retained trainer actors, archive access and identical stored history through v2 play.
- **Multiplayer** used separate owner and Test Trainer sessions to invite and join, deny cross-owner registration and actions, ready teams and launch seven allied Pokémon, and exercise movement, attack PP, audited reactions, free replacement after reconnect, paid deployment, and victory and historical results. The readiness and tactical races each committed one command at the shared revision. Rejected stale and duplicate submissions did not create extra events.

## Storage and rollback

The encounter model and v2 readiness use the current JSONB columns. The change in `src/db/schema/campaigns.ts:122` widens the TypeScript type of the existing column. Database DDL, migrations and backfills for this package are unnecessary.

A new disposable PostgreSQL 17.11 instance was provisioned using the three journal-listed SQL files followed by all six encounter phase files in the Checkpoint A order. The authenticated suite created v1 and v2 encounters side by side. It compared the v1 JSONB snapshot, lobby, archived marker, event rows and summary before and after v2 commands. It also compared the seeded personal trainer and Pokémon before and after both campaigns.

A custom-format `pg_dump -Fc` and `pg_restore --exit-on-error` to a new disposable database matched ordered row digests and counts across 13 tables. Restored counts included 2 users, 3 sessions, 1 personal trainer and Pokémon, 2 campaigns, 3 campaign memberships and trainers, 13 campaign Pokémon, 1 invitation, 4 encounters, 64 ordered events and 3 history rows. Both completed v2 records survived with their model tags, and v1 retained one completed and one setup record. All restored row revisions matched their snapshots. The disposable container was removed after verification.

Mixed-version rows require readers and writers that preserve both model contracts. Any later operational rollback must retain those readers and writers and protect stored snapshots. Existing rows need no migration or retrofit.

## Checkpoint C verification before the default switch

The results in this section describe the original gated development implementation. The final default was verified separately below.

| Command | Result |
| --- | --- |
| `npx --no-install tsc --noEmit --incremental false` | Exit 0. |
| `node scripts/test-engine.mjs` | Exit 0. All 14 engine/data suites passed, including 34 environment scenarios. |
| `node scripts/test-phase-7a.cjs`, `node scripts/test-phase-7b.cjs`, `node scripts/test-phase-7b-completion.cjs`, `node scripts/test-phase-7c2.cjs`, `node scripts/test-phase-7d.cjs`, `node scripts/test-phase-7e-a.cjs`, `node scripts/test-phase-7e-a1.cjs`, `node scripts/test-phase-7e-a2.cjs` | All exit 0. 106 assertions across lifecycle, combat, history, preferences and multiplayer checks. |
| `node tests/campaign-adventure.test.cjs`, `node tests/battle-preparation.test.cjs`, `node tests/encounter-management.test.cjs`, `node tests/battle-results.test.cjs`, `node tests/collection-sheet.test.cjs`, `node tests/combat-target-memory.test.cjs`, `node tests/saved-battle-entry.test.cjs`, `node tests/rf2a-legacy-compatibility.test.cjs`, `node tests/rf2b-v2-combat.test.cjs` | All exit 0. Includes automated reaction choice and explicit human GM control, in addition to the Checkpoint B scheduler and compatibility fixtures. Two route fixtures now use complete v1 snapshots to exercise validation. |
| `node tests/combat-ai.test.cjs <compiled core>`, `node tests/encounter-history.test.cjs <compiled history>` | Exit 0 with the documented CommonJS compilation. AI 15 assertions, history 8. Direct calls without the compiled arguments fail at loading. The Phase 7a standalone file also requires a loader and passed via its wrapper above. |
| `node tests/combat-hud.browser.cjs`, `node tests/encounter-management.browser.cjs`, `node tests/battlefield-editor.browser.cjs`, `node tests/battle-results.browser.cjs`, `node tests/gm-center.browser.cjs` | All exit 0 on final isolated runs or suite runs. The battlefield editor initially timed out on an invalid-drop assertion during concurrent testing and passed on isolated rerun. V2 HUD fixtures cover solo and multiplayer setup, individual initiative, no trainer entries, additional deployment and free replacement on mobile. |
| `node tests/rf2c-v2-lifecycle.integration.cjs` with `RF2C_VERIFY_DISPOSABLE_DB=true` and local `rf2c` | Exit 0, 113 authenticated HTTP assertions. Two parallel readiness submissions and two parallel tactical commands each produced one success and one stale conflict. Covered production and flag-off v2 rejection, ownership, prompt replay, seven allied deployments, movement, PP, reactions, replacement after reconnect, documented GM override, completion and history. |
| `node tests/invitation-dev-login.integration.cjs` with `RF11_VERIFY_LOCAL_DB=true` and local `rf11` | Exit 0. Two real Chrome sessions, production and flag-off dev login rejection, invite lifecycle and v1 owner-scoped registration. Rollback succeeded. |
| `node tests/rf2b-v2-combat.test.cjs` with `RF2B_VERIFY_DISPOSABLE_DB=true` and local `rf2b` | Exit 0. V1/v2 JSONB storage, stale predicate, event order and rollback. |
| `node scripts/audit-game-data.mjs public/data --strict` | Exit 1, the same 36 baseline issues. 20 unmatched moves, six unknown Pokémon types, five unknown move types, two invalid hit dice and one each invalid name, missing elemental type and invalid PP. |
| Read-only lookup in the local manual-acceptance database | Confirmed both reported v1 records and the successful solo v2 record by exact ID. No fixture reruns were required for this documentation update. |
| `git diff --check` and `git diff --cached --check` | Exit 0. New files checked for trailing whitespace separately. |

## Final default verification

The owner confirmed all manual acceptance tests passed, including genuine v2 solo and multiplayer play. The following automation independently checks the final ordinary creation path.

| Check | Result |
| --- | --- |
| `node tests/rf2c-v2-lifecycle.integration.cjs` with the disposable `rf2c` opt-in | Exit 0 on isolated rerun, 116 authenticated HTTP assertions. Confirmed the same ordinary v2 POST with the former opt-in absent, including a production-mode handler on loopback. Verified creator role and campaign policy, forbidden model overrides, exact-ID read, creation event, and the existing multiplayer readiness/tactical races. The v1 control was seeded before testing to verify its stored model, archive, event and history compatibility. The first concurrent fixture run hit a Windows Chrome `DevToolsActivePort` file lock during browser startup. |
| `node tests/invitation-dev-login.integration.cjs` and `node tests/rf2b-v2-combat.test.cjs` with disposable database opt-ins | Exit 0. Production, flag-off and origin rejection for Test Trainer remained enforced. Invitation, v2 roster ownership, mixed-model JSONB, optimistic revision, event order and rollback passed. |
| Disposable PostgreSQL backup and restore | `pg_dump -Fc` and `pg_restore --exit-on-error` matched row counts and digests across 13 tables, including 5 encounters, 65 events and 3 histories. Existing migration files provisioned the disposable copies. The finalization adds no schema change. |
| `npx --no-install tsc --noEmit --incremental false`, `node scripts/test-engine.mjs`, eight Phase 7 runners and nine focused suites listed above | Exit 0. Engine/data suites 14/14 and 106 phase assertions. |
| Five browser suites listed above | All exit 0 in the final sequential run. Headquarters, Battle encounters and GM Center used the same ordinary fixture request and opened the returned saved ID. The authenticated suite verified its real server response. The HUD suite also verified the isolated Sandbox. |
| `node scripts/audit-game-data.mjs public/data --strict` | Exit 1 with the same 36 raw-data findings. |

## Git and requirement traceability

| Checkpoint | Local commit |
| --- | --- |
| RF.1 / RF.1.1 stabilization | `675a5fe` |
| Approved RF.2A contract and legacy fixture | `2ba9724` |
| Approved RF.2B–D engine and deployment | `6d8b147` |
| RF.2E–G and ordinary v2 creation | Local finalization checkpoint containing this report on `feat/rf2-pokemon-only-combat` |

The owner-provided assignments and the RF.3 design are kept outside the RF.2 commit.

The [requirements matrix](../v2-audit/REQUIREMENTS_TRACEABILITY.md#rf2-checkpoint-c-evidence) retains all 46 IDs. It records gated v2 runtime evidence for G01–G07 and G09–G13, campaign ownership and isolation for G14–G16, and existing rule-based opponent support for G35. G08 remains limited to the disabled policy. G15 covers selected encounter teams at this gate. G42 retains configurable shared storage access permissions and remains future work. The [bug register](../v2-audit/BUG_REGISTER.md#rf2-checkpoint-c-disposition) records the v2 resolution of B04 and retains B03 and B05.

## Open items

- Discord OAuth end to end was skipped. The test owner used a fixture database session. Test Trainer used the real dev-login form. No production activation or production database verification was part of this checkpoint.
- The strict raw-data audit reports the 36 baseline findings. The first concurrent battlefield editor fixture run timed out and the isolated rerun passed. Additional standalone checks passed with their documented loaders or compiled arguments. See the verification table.

- B03 still covers durable human reaction decisions across clients and recovery after a controller leaves. The verified human encounter used explicit GM adjudication. Automated opponent reactions use existing server-side decision logic. This gap limits unattended human multiplayer play when a route provokes reactions.
- B05 still covers populating `startedAt` and using it to enforce late joining.
- Bag access is disabled pending authoritative campaign inventory. The six-Pokémon limit applies to selected encounter teams. Persistent travelling/storage remains future work.

## Manual acceptance checklist

1. Use a disposable database with the existing migration lineage. Sign in with creation permission and use **Create New Encounter → Create encounter** from Headquarters, Battle encounters and GM Center. Verify model 2 in the API. Use a retained v1 snapshot as the legacy control.
2. In solo, select two active allies and a reserve, add and place an opponent, then launch. Confirm independent initiative, Pokémon portraits and turns, and normal move PP and dice. Switch in round one and check the outgoing action, entry round and reaction lock.
3. In multiplayer, invite Test Trainer into another Chrome profile. Select seven active allies across both trainers. Ready both teams, try an unauthorized launch and a cross-owner move, then start as owner. Have both profiles try the same revision and confirm one write succeeds. Complete two rounds and check the logged reaction decision.
4. Faint an allied Pokémon. Reload the battle in a fresh Test Trainer session and place its free replacement. Try an occupied destination, verify pending state, and confirm the entrant can act and react on its first eligible turn. Enable additional deployment in a separate preparation and check spawn selection and action cost after launch.
5. Complete a v2 battle and open the exact results link. Check the Pokémon-only roster, entry rolls and event order. Open exact v1 active, paused, completed and archived battles and inspect trainer contributions. Open Sandbox and confirm it remains local.
6. Verify ordinary creation with the prior opt-in absent and production configuration in the disposable harness. Confirm Test Trainer sign-in still requires the development-only gate. Check campaign ownership, memberships, collections and earlier results.
