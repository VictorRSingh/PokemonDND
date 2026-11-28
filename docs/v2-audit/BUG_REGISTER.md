# Bug register

Baseline d85ca9311fdbc05f3d0a45ead57f941273945ec8. Confidence describes the source conclusion. Reproduction steps below are for isolated fixtures or a disposable campaign with test accounts.

## B01 — Saved solo preparation uses the sandbox builder

**High · confirmed in source and local browser fixture · authenticated occurrence unverified.** The saved encounter can be correctly created, navigated to and loaded. A new solo encounter has no multiplayer lobby, and the render branch treats that absence as a reason to render the prototype builder.

| Step | Source and observed contract |
| --- | --- |
| Submit | `src/components/campaign/CreateEncounter.tsx:21–58` guards duplicate in-flight requests, POSTs wild JSON to the campaign collection, validates the returned creation response and pushes the resulting URL. On uncertain creation it offers list reconciliation. The local marker is not server idempotency. |
| Create | `src/pages/api/campaigns/[id]/encounters/index.ts:5–14` returns 201. `src/services/persistent-encounters.ts:12–25` takes the campaign lock, checks active membership, creation permission and active status, generates a UUID and saves a setup snapshot and created event atomically. It returns row id, campaign id and status with the public state. Multiplayer gets an empty ownership/readiness lobby and individual initiative. Solo gets null lobby. |
| Link | `src/lib/encounter-management.ts:14–19` requires a matching campaign, setup and valid id. `src/lib/campaign-adventure.ts:16–18` builds /campaigns/{campaignId}/battle?encounter={id}. Headquarters, Battle list and GM use the same helper or component. See `src/components/campaign/NextAdventureCard.tsx:20–24,65–67`, `src/pages/campaigns/[id]/encounters/index.tsx:87–105` and `src/pages/campaigns/[id]/gm.tsx:118–127,190–193`. |
| Route | `src/pages/campaigns/[id]/battle.tsx:38–67` takes the query from server-side props, validates and normalizes the id, checks membership/role, provides initial local state and keys the client by member, campaign and selected id. The historical new intent redirects to Battle encounters. |
| Read and hydrate | `src/pages/campaigns/[id]/battle.tsx:70–97,99–114,342–345` independently loads game data and the requested detail. It guards invalid/mismatched response, shows Opening saved battle until the id is accepted, and shows Battle unavailable on explicit load failure. Successful accept sets persistent, authoritative state, lobby and server id. `src/pages/api/campaigns/[id]/encounters/[encounterId].ts:13–16`, `src/lib/game-api.ts:7–27` and `src/services/persistent-encounters.ts:31–38` trace session, validated IDs, active membership and campaign-scoped GET. |
| Render | `src/pages/campaigns/[id]/battle.tsx:346–352` can say Persistent while also rendering the older Encounter Builder. The lobby requires setup and truthy lobby. The next branch requires only setup and renders Sandbox/Campaign roster, legacy map tools and Begin encounter regardless of persistence. Begin calls the local runner, which refuses persistent mode at line 125. Separate persisted Add and Start controls remain in the lifecycle section at line 351. |

**Local reproduction.** An in-memory adaptation of `tests/combat-hud.browser.cjs:10–96,104–137` mounted the real battle component with an explicit encounter UUID and intercepted detail GET. With setup state and a null lobby, it observed both Persistent and ENCOUNTER BUILDER. Clicking Begin encounter produced “This control is available in local sandbox only.” and zero POST commands. The same setup with an empty multiplayer lobby displayed “No trainers have registered a team yet.” and did not render the legacy builder. This isolates hydration and render behavior from real SSR, Discord, PostgreSQL and the create API.

**Authenticated reproduction to run.** As an active solo campaign owner, use Create New Encounter from Battle encounters. Confirm response 201 with setup, matching UUID in the URL, and detail 200 with the same UUID and null lobby. After game data loads, inspect the Encounter Builder and select Begin encounter with valid sample choices. Expected persistent team/enemy preparation and a server-backed start. Source predicts legacy builder and a local-only rejection from Begin. Verify the exact URL, play mode, lobby shape and response codes for the original report before attributing every occurrence to this path.

| Entry | Source conclusion |
| --- | --- |
| Existing encounter / resume | HQ filters open encounters and prompts when several exist, and Battle/GM use the exact id. The same loaded setup branch reproduces the solo issue. Active and paused snapshots use subsequent arena branches. |
| Direct URL / refresh | Explicit UUID goes through SSR and detail recovery again with the same id. A failed explicit detail fetch shows unavailable. There is no explicit-UUID fallback to the local builder during fetch. |
| Multiplayer join | Invite join establishes campaign membership, after which the player follows the encounter link and reads shared setup. A newly created multiplayer row has a truthy empty lobby and reaches MultiplayerLobby after registry load, even before any team is registered. Older multiplayer rows with null lobby would reproduce the wrong branch and use the no-lobby manage authorization path. Presence of such rows and any recent multiplayer incident remain unverified. See `src/services/campaign-invitations.ts:34–56` and `src/services/persistent-combat.ts:20–45`. |
| Bare battle URL / sandbox | The bare route starts with local setup before optional browser recovery and a failed implicit recovery can leave local setup. Explicit sandbox suppresses automatic recovery, but the local screen still offers manual saved encounter recovery. See `src/pages/campaigns/[id]/battle.tsx:42–51,99–125,346–352`. |

Missing migrations, permission/session failures and invalid response identities remain environment-specific suspects for failed reads. These errors generally yield unavailable or creation failure on the explicit path. They do not explain successful solo detail loading followed by the builder. No production or authenticated browser reproduction was performed.

**Fix boundary for approval.** Introduce an explicit route/entry state and isolate local preparation. Render a persisted preparation surface for solo and multiplayer using existing server commands and role checks. Handle null multiplayer lobby explicitly under a compatibility policy. Preserve ids, error recovery and archive semantics. Test POST → push → actual route render for solo and multiplayer, exact direct URLs, refresh, Back/Forward, 401/404/500, invalid ID/shape, archival, stale version, and explicit sandbox isolation. Assert absence of sandbox actions on persistent setup and validate a real start command. Current helper/fixture tests cover portions of the chain and do not establish this full SSR-to-setup result.

## B02 — Saved battle pages require active campaign status during bootstrap

**High · confirmed source defect · runtime unverified.** Create a saved battle in an isolated campaign, change campaign status to paused, then open its explicit URL or reload. Expected an accessible saved snapshot or a specific read-only state. The SSR always calls the local new-encounter factory, which rejects non-active campaigns, and the catch returns unavailable before the saved read. The detail service requires active membership and record scope, independent of campaign status. Evidence at `src/pages/campaigns/[id]/battle.tsx:38–52`, `src/engine/core/campaign-rules.ts:23–28`, `src/services/persistent-encounters.ts:31–38`. Regress paused and completed campaign deep links independently of mutation permissions.

## B03 — Opportunity reaction handoff and participant loss can strand play

**High · confirmed missing source paths · live incidence unverified.** In human multiplayer, have a player leave enemy reach. The mover gets local choices, while server ownership rules require the DM to adjudicate. No durable pending command lets a second client consume that exact move proposal. A separate scenario removes a registered player or their player role mid-setup or during their turn. Stored ownership remains and can block launch or leave no eligible controller in automated mode. Evidence at `src/pages/campaigns/[id]/battle.tsx:150–180,187–188`, `src/engine/core/multiplayer.ts:10–12,13–39`, `src/services/campaign-members.ts:19–60`, `src/services/persistent-combat.ts:39–45`. Check the reaction path with two accounts and refresh during the window. Test role loss before start and during a turn. Require one audited resolution and stable readiness and version handling.

## B04 — Replacements inherit historical initiative

**High · confirmed v2 requirement conflict.** In a battle with at least two available sides, replace a fainted ally whose slot is later in the current round with a healthy reserve. The reserve substitutes into the existing slot, and the next turn scan admits it as eligible. There is no independent roll or first eligible round. A voluntary switch spends the action and cannot occur in round one, but a Pokémon recalled earlier can reenter by switching because it was removed from its old slot. No general same-round redeploy ledger exists. Evidence at `src/engine/core/battle-completion.ts:8–34`, `src/engine/core/encounter.ts:32–35,55–67`. Test deterministic entry, ordering on both sides of the cursor, repeated recall and deploy, and exhaustion of eligible actors. Current behavior is part of the legacy snapshot contract.

## B05 — Late-join policy has no normal start timestamp writer

**Medium · confirmed source gap.** Disable late joining, start a battle, then attempt to redeem an existing invite in an isolated campaign. The guards only apply after startedAt exists, and the normal creation and combat transition services omit that field. Evidence at `src/db/schema/campaigns.ts:41–53`, `src/services/campaigns.ts:31–76`, `src/services/campaign-invitations.ts:14–22,34–56`, `src/services/campaign-members.ts:62–74`, `src/services/persistent-combat.ts:59–64`. Test invite issue/redeem and membership restore across the agreed start transition under concurrent requests.

## RF.1 disposition

B01 and B02 are repaired locally. The saved route loads and validates an authoritative snapshot before rendering. Solo setup has server-backed preparation and inactive campaigns can open authorized saved reads. SSR and local browser fixtures verify these paths. The original authenticated incident and a live new multiplayer reproduction remain unverified. B03, B04 and B05 remain open. See [RF.1 verification](../TESTING.md#rf1-baseline-stabilization).

## RF.2 Checkpoint B disposition

B04 remains the legacy contract and is verified by the accepted v1 fixture. The gated v2 engine rolls each Pokémon's first initiative and defers mid-battle entries to the next round. B03 reaction/participant continuity and B05 campaign-start enforcement remain open. [Checkpoint B evidence](../implementation/RF2B-Versioned-Combat-Checkpoint.md)

## RF.2 Checkpoint C disposition

B04 is resolved for v2, now the approved default for new persistent encounters. First entry rolls individual initiative, replacements wait until the next round, and legacy v1 keeps its historical slot behavior. B03 remains open for durable multi-client human reaction decisions and recovery after controller loss. The verified human encounter used explicit GM adjudication. B05 remains open for campaign lifecycle. [Checkpoint C evidence](../implementation/RF2C-Integrated-Combat-Checkpoint.md)

## RF.3 Checkpoint A proposal

B05 is confirmed in the inspected checkout. The proposed Begin Adventure transaction records the first current start and uses the campaign lock shared by invite issue, redemption and member restoration. Legacy prior play can establish effective start for admission without altering historical dates. The gap remains open pending implementation and authenticated concurrency verification. B03 remains separate. [B05 proposal](../implementation/RF3A-Campaign-Lifecycle-Checkpoint.md#b05-start-and-legacy-reconciliation)

## RF.3 Checkpoint B evidence

B05 is repaired in the RF.3B working tree and awaits owner acceptance. A successful Begin Adventure or first authorized direct battle launch writes the only current start timestamp. PostgreSQL tests cover both start/redemption orders, concurrent issue/redemption, active-member reconnect, role promotion, restore, and legacy starts without fabricated dates. B03 remains open for durable human reaction handoff and participant continuity. [Lifecycle verification](../implementation/RF3B-Campaign-Adventure-Checkpoint.md#verification)
