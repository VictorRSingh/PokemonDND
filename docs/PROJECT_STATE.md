# Project state

Audit date 2026-11-26. Local branch `feat/core-rules-engine`, base commit `677e50f`. The starting `git status` showed nine modified source files and untracked phase docs, SQL, scripts, tests, lobby, engine modules, services and routes. This audit includes that working-tree implementation.

## Current capabilities

| Area | State in the checkout |
| --- | --- |
| Identity and access | Discord sign-in with database sessions, active-membership gating, owner/DM/player checks and personal record ownership filtering. |
| Campaigns | Create, list, update and delete campaigns. Manage member roles and status, issue and revoke invites, join or restore eligible members, and configure campaign rules. |
| Trainers and Pokémon | Personal trainer and Pokémon CRUD. Campaign player can create a fresh trainer or copy their personal trainer and roster when unrestricted import is enabled. |
| Persistent encounters | Create/list/load saved encounters, manage lifecycle, submit versioned setup and combat commands, and persist event and result history. Local sandbox remains available as a separate arena mode. |
| Combat | Turn and initiative handling, tactical movement and reactions, supported Pokémon moves and status/ability effects, trainer actions, switching, manual rulings, digital/physical/hybrid dice and automated enemy actions. |
| Multiplayer | Shared lobby state, team selection and readiness gating, owner-scoped commands, manager controls and polling-based synchronization. |

See [architecture](ARCHITECTURE.md) for routes, services and migration lineage.

## Findings and implementation gaps

| Priority | Finding | Evidence and impact |
| --- | --- | --- |
| High | Migration history is split | `drizzle/` covers the base schema. Phase SQL under `migrations/` is outside that journal. A database provisioned from the generated journal alone lacks tables or columns used by current encounter paths. The root SQL snapshot is older than the authoritative combat and lobby schema. |
| High | Membership changes can strand multiplayer combat | `campaign-members.ts` changes eligibility without updating stored encounter ownership. `persistent-combat.ts` blocks start for inactive registered owners. `multiplayer.ts` restricts allied removal to the owner and disallows manager override in automated mode. An ineligible owner can leave stale setup registrations or an allied turn without a controller. |
| High | Fresh campaign trainer has no campaign roster acquisition flow | `campaign-characters.ts` creates an empty fresh roster and the campaign character route supports reads and creation. Multiplayer requires roster-backed allies, so campaigns that block imports lack an application path to populate a fresh trainer's team. `dm_approval` is selectable in human/assisted modes and the import service rejects it without an approval workflow. |
| Medium | Late-join window has no normal start writer | Invitations and member restoration consult `campaign.startedAt`. The reviewed campaign and encounter paths do not set it, leaving the late-join toggle dependent on a timestamp that normal play does not populate. |
| Medium | Human multiplayer reaction handoff is incomplete | The service accepts reactions on a movement command, while `authorizeMultiplayer` prevents a non-manager mover from supplying reactions or declining. The arena keeps pending movement in local React state and pauses polling while it is pending. There is no persisted reaction request for the DM to consume independently. |
| Medium | Encounter reads and polling scale with complete logs | The detail API loads the encounter row and its full event log with separate queries. The arena polls this endpoint every second and discards network errors. Long encounters grow response size and the separate reads can observe different commits. The campaign lock also serializes encounter commands across the same campaign. |
| Medium | Input and engine contracts are duplicated | The detail route defines a command schema and casts the parsed value to a separately defined engine union. The arena mixes sandbox, persistent transport, dice replay, permissions, setup and HUD rendering in one large page. Both raise the maintenance cost of keeping modes and commands aligned. |
| Medium | Rule and encounter coverage remains partial | The API accepts multiple encounter kinds and the arena's create control always sends `wild`. Generated opponents require supported moves. Normalized datasets explicitly mark unsupported combat handlers. Completed battles save history without applying HP, PP, inventory, XP, or other consequences to the campaign roster. |
| Medium | Database and multi-client behavior lack automated integration verification | Existing assertions focus on rules, phase contracts and summaries. No wired package test command or checked-in end-to-end flow was found for OAuth, migration application, transactional race handling or two-browser readiness and turn recovery. |
| Low | Setup and operations documentation lag implementation | The README describes local browser storage and omits the database, Discord credentials and manual phase migrations. `start:prod` installs packages and invokes sudo. The Dockerfile uses `npm install`; the checked-in scripts give limited structured diagnostics for unexpected API errors. |

Findings are from source inspection. Behavioral candidates involving simultaneous users, role changes and database state were not reproduced against a running system.

## Development and verification

- `git status` ran successfully. Existing source and phase work was present before the audit.
- `npx tsc --noEmit` passed with exit code 0.
- `npm run dev`, `npm run build`, `npm start` (port 3002), `npm run lint` and `start:prod` are exposed in `package.json`. The latter handles installs and builds and was not run.
- `scripts/test-engine.mjs` orchestrates core and data checks, with `--core-only` available. `scripts/validate-*.mjs` covers normalization, references, registries and engine domains. Phase 7 CJS scripts use TypeScript transpilation and assertions for lifecycle, combat/history and lobby increments. The standalone `tests/` files include AI, history and Phase 7a checks, with some requiring compiled modules as arguments.
- Live Discord login, PostgreSQL migration/application state, browser multiplayer and deployment behavior were outside the verification scope.

- `node scripts/test-engine.mjs` passed all 14 suites. Data validators reported five documented unresolved TM references and two known unavailable moves.
- All eight `scripts/test-phase-*.cjs` runners passed (106 assertions total). Standalone test files were inventoried.

## Phase 7E implementation status

| Package or capability | Status | Evidence |
| --- | --- | --- |
| A | Implemented in the working tree | Lobby JSONB migration, server ownership and readiness checks, manager setup and start, and multiplayer individual initiative. |
| A.1 | Partial | Player-scoped roster, explicit human/assisted manager override, current-turn actor and reserve selection, and remote dice replay through polling. Playback has no server synchronization barrier. |
| A.2 | Implemented in source with browser behavior unverified | Trainer cards, active/reserve editing, enemy add/remove, readiness progress and manager battlefield drawer. Each team edit saves separately. |
| Post-battle campaign progression | Planned relative to the onboarding goals | Progression math helpers exist and the completion transaction records history. Campaign HP, experience, inventory and progression still lack writeback. |
| Joining an in-progress campaign | Partial | Eligibility checks exist. The normal lifecycle lacks a writer for the campaign start timestamp. |
| Configurable Pokémon control | Partial | Ownership and explicit DM overrides are implemented. Broader configurable control policies lack a verified workflow. |

The package notes describe historical typecheck blockers. In this checkout the onboarding reruns of `git status`, `npx tsc --noEmit` and `git diff --check` all exited successfully. Git reported LF-to-CRLF warnings on existing tracked changes. Git does not check untracked files in that invocation. The 14 engine suites and eight phase runners above passed in the preceding audit against this working-tree baseline. They were inventoried for onboarding and were not rerun on this pass.

## Recommended order after approval

1. Establish a reproducible, data-preserving migration path covering the current schema. Verify both a clean install and upgrade in disposable databases.
2. Define what happens to setup ownership, readiness and active turns when players leave or change roles. Verify start and recovery with two accounts in human and automated DM campaigns.
3. Add a campaign-only roster path for fresh trainers and settle which import policies need dedicated workflows. Establish when the campaign start timestamp should be recorded.
4. Confirm tabletop rulings for reaction handoff, replacement and post-battle effects. Then design transactional progression and add coverage that proves personal records stay isolated.
5. Verify OAuth, migration application, multiplayer polling and version conflicts end to end. Refactor the battle page at tested seams as those workflows change.

## Known raw-data technical debt

The Stage 3 strict raw-data audit (`node scripts/audit-game-data.mjs public/data --strict`) exited 1 with 36 existing issues. Counts were 20 unmatched moves, 6 unknown Pokémon types, 5 unknown move types, 2 invalid hit dice, 1 invalid or duplicate name, 1 missing elemental type, and 1 invalid PP value. The normalized-data validators passed. The failure was accepted for this checkpoint only. Dataset corrections remain future work.
