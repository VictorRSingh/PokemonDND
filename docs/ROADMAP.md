# Development roadmap and handoff

## Current status (2026-12-05)

| Area | Status |
| --- | --- |
| Move automation | The [catalog audit](implementation/move-automation-audit.json) records 673/673 executable moves. Use the parity ledger for exact handbook verification. |
| Multiplayer | MP2 is integrated. [QA acceptance](implementation/MP2-QA-Remediation.md) still calls for an authenticated three-profile browser journey on disposable PostgreSQL, plus solo regression. |
| Backend separation | The [DS1 frontend contract](implementation/DS1-Frontend-Contract.md) is a design checkpoint. The existing Next.js runtime remains in use. |
| V1 retirement | Requires a saved-encounter inventory and a compatibility plan for existing snapshots and practice battles. |

## Historical audit and Phase 7 planning

The [original roadmap](PokemonDND-Roadmap.md) is preserved with its historical Phase 7A baseline and later plans. The accepted milestone here is the initial audit. Phase 7 packages described below are existing work evidenced in the local checkout. Ticket scopes and ordering in the proposal require approval.

### Proposed UX work in the audit

Phase 7E Package A.2 browser acceptance is temporarily paused at the accepted Git checkpoint `6fbc90f`. The immediate focus is Phase 7 UX.0, a source audit of campaign navigation, roster onboarding, team selection and readiness, and the battle experience. See [UX audit](design/UX_AUDIT.md), [player journeys](design/PLAYER_JOURNEYS.md), and [UX roadmap](design/UX_ROADMAP.md). The visual direction and implementation sequence require approval. The A.2 acceptance step below remains pending and should resume against the agreed UX baseline.

## Proposed sequence

| Order | Proposed milestone | Acceptance evidence |
| --- | --- | --- |
| 1 | Verify Phase 7E A.2 in two browsers against a prepared local database. Document behavior at existing baseline before changing it. | [Testing checklist](TESTING.md) recorded with accounts, modes, browsers and known failures. |
| 2 | Reconcile Drizzle and phase SQL. Establish the tested provisioning path needed for browser verification if the local database is missing prerequisites. | Clean and upgrade trials on disposable databases with schema parity and preserved fixtures. |
| 3 | Define and implement ownership and disconnect recovery for setup and battle. | A departed or demoted member has an explicit resolution path. Ready/start checks and turn versions remain consistent during concurrent changes. |
| 4 | Add isolated campaign roster onboarding, design the DM approval workflow and establish the campaign start/late-join lifecycle. | Fresh players can field teams, approved imports remain distinct from personal records, and before/after-start invitation policies are verified. |
| 5 | Resolve tabletop interpretations and cover agreed switching, trainer, reaction and termination mechanics. | [Rules](GAME_RULES.md) decisions cite the applicable source or campaign ruling and have focused tests. |
| 6 | Implement campaign progression and recovery once rules and roster ownership are settled. | Completion is repeat-safe and transactional. Player HP, XP and consumable changes follow the approved policy and personal rows remain isolated. |
| 7 | Extend integration coverage throughout the milestones and consolidate it as a release gate. | OAuth, migration, two-client readiness/ownership, version races, reconnect and history persistence are reproducible. |

## Baseline inventory

Stage 2 began on `feat/core-rules-engine` at `677e50f` with no staged changes. The following source changes predate the handoff.

- Modified source includes `src/db/schema/campaigns.ts`, `src/engine/core/{battle,encounter,random,trainer-prototype,types}.ts`, `src/pages/campaigns/[id]/{battle,index}.tsx`, and `src/services/campaign-characters.ts`.
- New source includes `src/components/campaign/MultiplayerLobby.tsx`, `src/engine/core/{battle-preferences,combat-ai,encounter-history,multiplayer,persistent-combat,persistent-history,persistent-lifecycle}.ts`, the collection and detail encounter APIs under `src/pages/api/campaigns/[id]/encounters/`, the API and page for history, and `src/services/{persistent-combat,persistent-encounters,persistent-history}.ts).
- New migration artifacts include `migrations/phase-{6.5.9,7a,7b,7d,7e-a}.sql`. The root `phase7-database-schema.sql` is an older schema snapshot and needs a separate inclusion decision. There are no status changes under the generated `drizzle/` directory.
- New test artifacts include eight `scripts/test-phase-*.cjs` runners and three standalone assertions under `tests/`. Existing untracked docs include the prior onboarding files, original roadmap and Phase 7A through A.2 notes. Stage 2 adds the permanent docs and extends `AGENTS.md`.
- No clearly unrelated tracked changes appeared in the status inventory. Review the root dump, overlapping phase notes and standalone duplicate lifecycle assertions before staging. Git status alone cannot establish authorship or intent.

## Safe checkpoint strategy

Capture `git status --short --untracked-files=all`, the HEAD ID, and a reviewed tracked diff. A tracked patch alone omits untracked work. Inventory and preserve untracked files separately if a filesystem snapshot is approved. Review SQL dumps for scope and sensitive data before any backup or staging. Agree with the user on which Phase 7 artifacts belong together, then use explicit path staging after authorization. Keep the feature baseline and onboarding docs independently reviewable. Inspect the staged diff and rerun the agreed checks before requesting commit approval. Preserve all current work until ownership and scope are confirmed.

## Raw-data quality follow-up

The Phase 7E checkpoint accepts the existing 36 strict raw-data audit findings for this checkpoint only. Track the unmatched move references, invalid hit dice, name, type and PP issues as technical debt. Schedule a separately approved data cleanup with source verification and run both raw and normalized validators before closing it.

## UX.3 implementation handoff

The UX.1 and UX.2 visuals and UX.3 headquarters design are approved. Headquarters implementation now links directly to saved encounters and keeps the existing sandbox separate. See [UX roadmap](design/UX_ROADMAP.md) and [UX.3 verification](TESTING.md#phase-ux3-headquarters-acceptance). The next milestone requires approval. Phase 7E A.2 browser acceptance remains paused.

## UX.4 handoff

Dedicated campaign and personal collection screens are implemented and awaiting authenticated acceptance. Review the [UX roadmap](design/UX_ROADMAP.md) and [UX.4 checklist](TESTING.md#phase-ux4-collection-acceptance) before approving UX.5 battle preparation. UX.6 covers combat presentation. Phase 7E A.2 remains paused.

## UX.5 handoff

The [approved preparation prototype](design/UX5-Battle-Preparation.html) informed UX.5A–E, now implemented locally and awaiting authenticated acceptance. Run the [two-profile checklist](TESTING.md#phase-ux5-multiplayer-preparation-acceptance) before deciding on UX.6. Phase 7E A.2 stays paused. Stale-participant recovery and reaction handoff remain separate design work.

## UX.6 handoff

The immersive active battlefield is in the local working tree. Use the two-browser checklist in [TESTING.md](TESTING.md) before resuming subsequent UX work. Phase 7E A.2 stays paused. Multiplayer reaction handoff and stale-participant recovery are unchanged open issues.

## UX.7 handoff

Results and the Adventure Journal are implemented locally. Validate live campaign access, historical stability and read-only refresh behavior using the two-browser checklist. Applied damage and healing attribution and authoritative progression are separate follow-up work. Phase 7E A.2 remains paused.

## UX.7.2 handoff

Battle navigation, creation, preparation cancellation and ongoing management are implemented locally. Complete the authenticated owner/GM and player checklist before accepting UX.7.2. Reaction handoff and stale-participant recovery remain separate. Phase 7E A.2 stays paused.

### UX.8 GM interface handoff

The GM control center, encounter management, bestiary, party oversight, DM configuration, live HUD entry and responsive controls are implemented and await acceptance. Durable owned encounter removal is blocked. Decide and approve a history-preserving archive design before schema or service work. Keep Phase 7E A.2 paused. Run the two-profile UX.8 acceptance session before approving UX.9.

### UX.8.1 archive handoff

Archive and restore source and the approved migration are implemented. Apply the migration to the verified intended environment before authenticated acceptance. Verify creator denial, two-profile preparation visibility, unchanged historical results and restored readiness. UX.9 remains pending UX.8 acceptance and approval. Phase 7E A.2 remains paused.

### UX.9 handoff

The UX.9 implementation is ready for the authenticated checklist in [testing](TESTING.md). Confirm solo, human and assisted DM paths and two-profile archive, readiness and recovery before recording acceptance. After approval and a checkpoint, resume Phase 7E A.2 multiplayer acceptance. Discord Activity integration remains future scope.

## RF.1 review gate

The project owner reported RF.1 routing and preparation manual acceptance passed at RF.2 preflight. See the [RF.1 assignment](roadmaps/PokemonDND-RF1-Baseline-Stabilization.md) and [acceptance checklist](TESTING.md#rf1-baseline-stabilization). B03, B04 and B05 remain open.

## RF.1.1 review gate

The project owner reported RF.1.1 manual acceptance passed at RF.2 preflight. The campaign lifecycle refactor still needs to define the event that writes startedAt and activates late-join restrictions (B05). RF.2 combat implementation after A depends on approval of Checkpoint A.

## RF.2 accepted

The owner reports solo and multiplayer manual acceptance passed and approved v2 for ordinary persistent creation. The creation approval applies to the local source checkpoint. B03 durable reaction handoff and participant continuity stay with multiplayer recovery. B05 campaign-start enforcement stays with campaign lifecycle. [RF.2 handoff](implementation/RF2C-Integrated-Combat-Checkpoint.md)

## RF.3 Checkpoint B review

Review lifecycle and admission enforcement, local schema preservation, the world cursor, Continue Adventure, navigation and noncombat exploration. The owner accepted Checkpoints A and B. Checkpoint C separately covered encounter generation and scene-to-battle settlement. B03 stays with multiplayer continuity. [RF.3B acceptance checklist](implementation/RF3B-Campaign-Adventure-Checkpoint.md#acceptance-checklist)

### Checkpoint B owner acceptance

RF.3 Checkpoint B is owner-accepted. RF.3F–H were implemented under Checkpoint C with generation and authenticated integration verification gates. RF.5 retains automated adventure manual dice.

### RF.3 Checkpoint C review

Checkpoint B was finalized at `f33a288`. The owner demonstrated the integrated solo and multiplayer Bellwater Tower flow. The owner confirmed all RF.3 manual acceptance tests passed and formally approved Checkpoint C, including preparation contrast, compact dice controls and outcome-specific scene text. The finalized RF.3 commit is the baseline for RF.4 Checkpoint A. Full Discord OAuth remains open. RF.5 retains G07 automated adventure hybrid dice, B03 continuity and expanded GM automation. RF.6 retains the comprehensive preparation and combat interface redesign. [Acceptance walkthrough](implementation/RF3C-Integrated-Adventure-Checkpoint.md#manual-acceptance)
