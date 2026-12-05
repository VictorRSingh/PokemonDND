# Project state

## Integrated baseline (2026-12-05)

| Area | Current state |
| --- | --- |
| Move automation | The [catalog audit](implementation/move-automation-audit.json) records 673/673 executable moves, including 84/84 starter moves. Individual handbook parity is tracked in the [parity ledger](implementation/verified-handbook-moves.json). |
| Multiplayer | Lobby, adventure, Bellwater presence, and saved combat are wired to Socket.IO. REST remains authoritative for campaign commands. The [MP2 QA report](implementation/MP2-QA-Remediation.md) records the outstanding authenticated three-profile browser and PostgreSQL acceptance. |
| Combat compatibility | New saved encounters use V2. Existing V1 snapshots and the practice sandbox retain their current paths. |
| Backend migration | [DS1 frontend contract](implementation/DS1-Frontend-Contract.md) prepared. The current application still runs on Next.js and the custom Socket.IO launcher. |

## DM World Quest Studio authoring extension (2026-12-05)

Custom campaign adventure definitions now support prerequisite objective chains, objective-gated story/skill/encounter actions, and structured dialogue lines. The command service checks requirements even for forged or stale UI submissions; player views omit locked actions and return saved objective status. Objective state persists in the existing per-run table and mutation uses campaign revisions, event history, and idempotent command receipts. Owner/DM publication remains campaign-scoped. See [implementation report](implementation/DM-World-Quest-Studio-Capabilities.md).

The additive `migrations/rf3d-quest-authoring.sql` is not represented in Drizzle's base journal. Apply it after the RF.3 foundation before deploying this schema-dependent authoring code. Automated disposable PostgreSQL migration verification was attempted but this environment denied Docker (`spawnSync docker EPERM`); do not treat migration execution as verified here.

## Implementation references

- [Move automation handoff](implementation/Move-Automation-Handoff.md)
- [Multiplayer gameplay](implementation/MP2-Gameplay.md) and [realtime integration](implementation/MP2-Realtime-Integration.md)
- [Multiplayer QA status](implementation/MP2-QA-Remediation.md)
- [Frontend contract](implementation/DS1-Frontend-Contract.md)

## Historical baseline audit (2026-11-26)

The capability and gap tables below record the November audit. Use the implementation references above for subsequent changes.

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

## Campaign entry UX checkpoint

The local UX.1 and UX.2 campaign entry work adds a scoped game layout, navigation and shared controls for the campaign menu, creator and invite form. Adventure cards use saved campaign names, descriptions, roles and status. Party counts and available avatars use the existing membership endpoint. Pokémon previews use the signed-in player's campaign roster. Missing preview data leaves the campaign selectable. Personal records, API authorization, campaign schema and combat mechanics retain their current contracts.

The menu's Continue Adventure action leads to the existing headquarters route. Lobby discovery, roster onboarding, and selection changes are deferred. Phase 7E A.2 multiplayer acceptance remains paused.

## Campaign headquarters UX.3

The approved UX.1/UX.2 visual language now extends to campaign headquarters. UX.3 adds an illustrated trainer showcase, sidebar, team preview dialog, party names and roles, role-gated tools, and next-action decisions driven by campaign, roster and encounter state. For players, trainer and saved team prerequisites precede battle suggestions. GM-only roles bypass those checks. One open encounter is offered directly, multiple open encounters require selection, and a completed encounter does not prevent authorized preparation.

The battle route accepts `?encounter=<saved-id>` and requests that specific encounter through the existing member-scoped API. Refresh preserves the URL. Missing, invalid or unauthorized battles show an unavailable state and a headquarters link. The existing creation intent and explicit sandbox route remain separate. The combat engine, lobby and HUD mechanics retain their existing contracts.

No trainer level or standalone inventory is presented without a backing campaign feature. Existing campaign import still reads a personal trainer and writes only campaign copies. Live authenticated two-browser behavior remains to be accepted, and Phase 7E A.2 remains paused.

## UX.4 collection implementation

The campaign trainer and Pokémon routes load the signed-in member's campaign copy. Personal Trainers and trainer details remain at `/app` and `/dm/[name]`. Both collections share accessible roster selection, HP presentation and Overview, Stats, Moves and Abilities tabs. Stats use saved scores and the existing tabletop modifier calculation. The normalized game reference supplies move and species descriptions. Optional fields appear when present, and combat-only PP, conditions and deployment are not inferred from a roster.

No new acquisition, progression, roster editing for campaign copies, or trainer combat stats were introduced. Collection tests use fixture data and mocked database queries to verify read and write boundaries. Live authenticated operation and persisted mutations await manual acceptance. The strict raw-data audit findings remain known debt.

## UX.5 preparation state

The multiplayer setup route renders the new player/GM preparation lobby, native team and bestiary dialogs, saved-field preview and role-aware launch controls. Registered ownership drives readiness counts. Unregistered campaign members may be shown separately. UI launch hints reuse the existing authorization gate and the server revalidates every command. Lobby updates continue through polling; stale, mismatched or out-of-order snapshots are ignored. A version conflict reloads authoritative state and shows an inline error.

Existing limitations remain. Campaign roster acquisition is unavailable, registered trainers who lose eligibility can block launch, and human multiplayer reaction handoff remains unresolved. No presence tracking, recovery policy, new map persistence, deployment changes or combat mechanics were introduced. UX.5 awaits authenticated two-browser acceptance.

### UX.5.1 battlefield editing

The authorized multiplayer setup editor provides click-to-place combatant cards and tokens, terrain brushes, fit and zoom controls, and advanced coordinates on the existing 15 × 15, 5 ft grid. The board renders confirmed encounter state and serializes writes through the existing persistence path. The engine still decides placement legality. Authenticated two-browser verification remains pending.

### UX.5.2 compact map and drag placement

The compact editor keeps its header and footer outside the scrollable map. The combatant rail groups allies, opponents and collapsible reserves. Pointer dragging previews legal destinations without moving the confirmed token. Valid drops use the existing placement command and never change deployment. Existing encounter polling and version checks still reconcile the board. Live two-browser verification remains pending.

### UX.6 active arena

The shared active HUD supports both sandbox and persistent encounters. Initiative, movement ranges, resources, move PP, HP and conditions come from encounter state or engine queries. Drag and click movement use the same tactical command. Selecting a move prepares an explicit target confirmation. The current attack adapter accepts one opposing Pokémon. Trainer support targets, the manual area preview and opportunity reactions retain separate existing workflows. Dice prompts and replay show available faces, while resolved engine log messages provide roll context where recorded. Live Discord and database-backed acceptance remain pending. Durable reaction handoff and stale-participant recovery remain open.

### UX.6.1 combatant rendering

The prior tile hover selector hid every direct span, including the combatant wrapper. The shared tile rule now scopes that fade to coordinates. A literal CSS question mark had appeared on each reachable empty tile. Reachability now uses a translucent layer over the configured terrain, and route costs appear in destination feedback. Existing visibility, movement and persistence rules still apply. The mobile HUD measured approximately 85.6 px in the Chrome fixture.

### UX.7 archive

Saved results use the completed encounter snapshot and ordered events. Legacy records fall back to the archived HP summary and capped log excerpt. Combat action counts are based on structured command actor IDs and unique encounter versions. Stored events do not provide applied damage or healing totals, a saved round/turn index per event, or confirmed reward and progression records. Results reads never apply progression, heal combatants, or synchronize campaign or personal records. Existing completion records the history in the encounter transaction. Authenticated multiplayer acceptance remains pending.

### UX.7.1 presentation refinements

The archive previously had a max width without a definite width inside a flex-column shell. It now fills its available width up to 1200 px across routes and tabs. Final lineup statistics exclude recalled reserves where historical initiative can establish participation. Portraits use larger presentation frames, and trainer avatar image decoration uses existing campaign membership data when available. Historical stats still come from the final snapshot. Trainer actions previously used separate markup and checked a single preselected target. Shared action cards now distinguish legitimate unavailability from the need to choose a legal target.

### UX.7.2 campaign Battle navigation

Both campaign nav bars previously pointed Battle at a headquarters fragment. Creation was buried behind a next-adventure decision that only offered it when no current encounters existed, and its old query link submitted on mount. Both nav bars now lead to the dedicated Battle destination. Explicit creation works with other preparations present when the actor has permission and the campaign is active. Pending and uncertain responses are guarded within the current tab. The existing API has no idempotency key, so an uncertain response requires a list review before another attempt. Cancellation closes a preparation through the existing terminate operation and records its historical result.

### UX.7.3 combat quality of life

The lobby previously displayed only readiness and opponent bullets. It now uses shared start predicates for team, readiness, eligible participants, opponents and placement. Move selection and snapshot updates previously cleared the transient target. Hostile preferences now use stable actor and target IDs, scoped to the account, encounter and saved or sandbox mode. Live target validation still governs confirmation. The shared campaign background previously used cover on the content box on mobile and the results artwork was sized to the banner. The viewport layer keeps the scenery scale stable as content expands.

### UX.8 GM interface

Baseline `ac2c348`. Active campaign owners and authorized GMs can open the control center from headquarters, including GMs without a trainer. Saved encounter counts, preparation and cancellation, normalized enemy selection, read-only campaign party inspection, existing mode and difficulty settings, and exact live HUD entry are available. The live drawer uses the accepted combat HUD and its existing command engine.

The working schema has creator ownership but no durable encounter archive or removal operation. Owned removal fails closed. See [decisions](DECISIONS.md) for the lifecycle matrix and [testing](TESTING.md) for fixture results and pending authenticated checks. Strict raw-data debt, live migration compatibility, reaction handoff and stale multiplayer participation remain separate work.

### UX.8.1 archive availability

Ownership-based removal now archives; restoration returns the encounter to the management list without restarting it. Completed historical results stay visible in the Adventure Journal and at their existing URLs. The migration was applied only in a disposable PostgreSQL 17 container. The intended application database still needs the approved migration before running this working tree. See [migration and acceptance instructions](TESTING.md). The 36 strict raw-data audit findings remain known debt.

### UX.9 final usability and polish

Baseline `4cd83b3` on `feat/core-rules-engine`. The only incoming working-tree file was the UX.9 brief. The accepted game layouts and rules continue to use existing components. Compact editor and HUD fit, exact saved-battle return navigation, stale list feedback, native settings focus and remote Battle polling were improved. Verification and fixture limits are documented. [Testing](TESTING.md) The configured development database was reachable and already had both UX.8.1 archive columns. UX.9 awaits authenticated acceptance. Phase 7E A.2 remains paused. Stale participants and reaction handoff are still open.

UX.9 source changes are in CampaignDialog, the campaign headquarters, Battle, Battle encounters and GM pages, and battle-preparation.css and combat-immersive.css. Coverage changes are in the HUD, battlefield editor, encounter management, results and GM browser fixtures and their shared ux-viewports.cjs matrix.

## RF.1 baseline stabilization

RF.1 started on feat/core-rules-engine at d85ca9311fdbc05f3d0a45ead57f941273945ec8 with the audit artifacts and RF.1 assignment already untracked. The checkout matched the audited source. Equivalence to the named baseline ZIP remains unverified.

Saved battle links now open the exact persisted encounter with explicit loading and unavailable states. Solo uses saved roster, opponent and battlefield preparation. Multiplayer retains lobby ownership, readiness and manager authorization. Inactive campaigns allow read-only saved battle viewing, and ambiguous multiplayer records with no lobby remain readable without accepting combat or lifecycle commands. Explicit sandbox is local, and the bare battle URL offers explicit recovery links. G42 now requires configurable shared storage access permissions. Inventory implementation remains future work.

Application and fixture verification is tracked in [testing](TESTING.md#rf1-baseline-stabilization). The project owner reported RF.1 and RF.1.1 manual acceptance passed at RF.2 preflight. This checkpoint did not independently rerun those manual checks. Disposable database migration lineage and full Discord OAuth remain separate verification items. No schema changes were needed.

## RF.1.1 invitations and development sign-in

Campaign headquarters now shows Invite Players beside View Party for eligible multiplayer owners, GMs and players. The compact dialog reuses the invitation panel available through DM settings. When a campaign is inactive or late joining is closed, the dialog explains the policy and still supports listing and revoking existing links.

A local, opt-in Test Trainer sign-in uses the existing NextAuth database session adapter and fixed dev-test-trainer-001 user. Development and production behavior, invitation verification and two-profile registration are tracked in [testing](TESTING.md#rf11-invitations-and-development-sign-in). The B05 startedAt lifecycle gap remains open.

## RF.2 accepted

The owner reports that RF.2 manual acceptance passed, including genuine v2 solo and multiplayer combat. New saved encounters use Pokémon-only model 2 from Headquarters, Battle encounters and GM Center. Model-aware preparation, combat and results retain support for existing v1 and v2 snapshots. The existing JSONB storage required no migration. B03 and B05 remain open. [Final RF.2 report](implementation/RF2C-Integrated-Combat-Checkpoint.md)

## RF.3 Checkpoint B review

The RF.3 branch starts at accepted RF.2 commit `a6b2fe9`. The owner-approved design is committed as `9528603`. RF.3B–E were finalized at `f33a288`. A first successful adventure or direct battle launch records start under the same campaign lock as admissions. Legacy prior play is recognized without filling unknown historical timestamps. The local development database has the verified additive RF.3 schema. Headquarters, read-only Continue Adventure, world autosave, GM Studio and the Bellwater exploration sample are available for owner review. B03, full Discord OAuth, and the 36 existing raw-data findings remain open. [Checkpoint B report](implementation/RF3B-Campaign-Adventure-Checkpoint.md)

### RF.3B.1 owner re-review

Manual review reported that the map needed visual routes and that automated campaigns could not use Bellwater's skill check. The corrections provide a reusable node map, authored automated rolls and human/assisted GM ruling controls, a campaign trainer skill profile, a clearer journal and a completion summary. The nullable profile migration is applied to local development after disposable verification. Checkpoint B remains open for owner re-acceptance. [Causes, results and updated walkthrough](implementation/RF3B-Campaign-Adventure-Checkpoint.md#rf3b1-adventure-experience-corrections)

### Checkpoint B owner acceptance

The owner accepted RF.3 Checkpoint B, including RF.3B.1 and the final skill-panel follow-up. Automated adventure manual dice remains deferred to RF.5 under G07. Checkpoint C built on this accepted local baseline.

### RF.3 Checkpoint C review

Checkpoint B is owner-accepted and committed at `f33a288`. Checkpoint C connects scoped adventure discoveries to existing model 2 battles and applies the authoritative result when returning to the same scene. The owner demonstrated the integrated solo and multiplayer loop in the Bellwater Tower walkthrough. Closeout adds a readable Pokémon picker, reachable dice dialog actions on short screens and authored post-battle scene text. Disposable PostgreSQL verification covered refresh recovery, victory, cancellation, defeat, draw, live termination and exactly-once outcome application. The owner confirmed all RF.3 manual acceptance tests passed and formally approved Checkpoint C and its closeout. Full Discord OAuth remains open. RF.5 retains B03, automated adventure hybrid dice and expanded GM automation. RF.6 retains the comprehensive preparation and combat interface redesign. [Checkpoint C report](implementation/RF3C-Integrated-Adventure-Checkpoint.md)
