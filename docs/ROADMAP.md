# Development roadmap and handoff

The [original roadmap](PokemonDND-Roadmap.md) is preserved with its historical Phase 7A baseline and later plans. The accepted milestone here is the initial audit. Phase 7 packages described below are existing work evidenced in the local checkout. Ticket scopes and ordering in the proposal require approval.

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
