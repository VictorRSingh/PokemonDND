# Development history

## 2026-12-05 - Move automation, multiplayer integration, and docs

- The checked-in move audit records executable handlers for 673 of 673 catalog moves and 84 of 84 starter moves.
- Integrated Socket.IO revision notifications and shared Bellwater presence with campaign lobby, adventure, and saved combat screens. The [QA remediation report](implementation/MP2-QA-Remediation.md) records the verification limits.
- Consolidated the project on `main` and organized the documentation by topic. See the [documentation index](README.md).

## 2026-12-05 · Reusable DM quest authoring

- Custom immutable adventure definitions now accept objective prerequisite chains, objective-gated choice/skill/encounter actions, and structured speaker dialogue lines.
- The campaign-scoped `rf3d-quest-authoring.sql` adds objective dependency storage. Server commands recheck gates, objective completion checks prerequisites, and player views hide locked actions while showing saved objective status and authored dialogue.
- Permission and domain validation coverage added. Branches use explicit completed-objective conditions; triggers continue through the supported choice, successful skill, and encounter-victory outcome paths. No arbitrary scripts or unsupported reward rules are executed.

Reconstructed from local Git history, migrations, phase reports, tests and source. Commit IDs identify historical changes. Phase reports describe development evidence, and working-tree implementation status is given separately. See [Project state](PROJECT_STATE.md) for current verification.

| Milestone | Local evidence |
| --- | --- |
| Character and Pokémon generator | Initial application at `e0e6719`; sheet and move refinements at `ac8cc5a`. |
| Authentication and personal persistence | Discord OAuth and Drizzle at `d6e4f21`, protected UI at `ddbc857`, personal trainer and Pokémon schema at `1fce4d8`. Generated migrations 0000–0001 cover these tables. |
| Campaign foundation | `3bb11a4` adds campaign schema and migration 0002. `84cb1e0` and `98df1f2` add campaign CRUD and administration. `c676f35` hardens invitations and `6362656` adds archival/deletion controls. |
| Canonical data and rules engine | Normalization and reference docs trace species, moves, abilities and natures. Phase 5 engine docs cover deterministic random, turn resources, status effects, replacement and outcomes. `0ae5a54` records engine outcomes/termination and `98704e8` covers engine readiness validation. |
| Phase 6 battle prototype | `16f9ebf` adds playable roster/sandbox combat. `30f9ae1`, `e67541d`, `8b75d76`, and `912fce7` cover tactical reactions, trainer actions, expanded actions and group encounters. `6d79ebb`, `3a8e5f7`, and `56fd810` cover dice modes/presentation and map editing. The phase 6.5.9 SQL in the working tree adds encounter history storage. |
| Phase 7A and 7B | Working-tree SQL and phase runners cover versioned encounter lifecycle, event details and server-side combat commands. |
| Phase 7C and 7D | Working-tree notes, arena and services cover server-backed HUD, recovery, difficulty behavior and authoritative completion history. Migration 7D adds history source. |
| Phase 7E A, A.1 and A.2 | Working-tree migration and tests cover lobby ownership/readiness, scoped rosters and override policy, then immediate-save team editing, enemy management and the battlefield drawer. Browser acceptance remains open. |

The handoff baseline is branch `feat/core-rules-engine` at `677e50f` plus local changes. A Git commit title, historical assertion count or a phase plan is insufficient evidence of deployed behavior.

## Local UX.4 working tree

- Added dedicated campaign trainer and Pokémon screens and linked them from headquarters.
- Reworked the personal trainer menu and roster using the shared Pokémon summary and existing personal APIs.
- Kept campaign roster data independent and retained the existing encounter lifecycle and authorization. Authenticated acceptance is pending.

## Local UX.5 working tree

- Rebuilt persistent multiplayer battle preparation with party cards, immediate-save team selection, searchable enemy preparation, and a battlefield preview and editor.
- Added inline setup feedback, role-aware readiness and launch controls, and snapshot-order validation for the existing poller.
- Preserved battle routing, authorizations, state transitions and the existing combat HUD. Authenticated multiplayer acceptance remains pending.

### Multiplayer readiness audit

Saved battle launch now requires at least two active player memberships and a registered, ready team for each active player. V2 and legacy encounter policy checks enforce the two-trainer minimum, and host/GM launch authorization remains server-side. Removing or leaving a player clears their encounter readiness; leaving and invitation-based rejoining also records an adventure-lobby unready event. Local policy, UI, lifecycle, TypeScript and diff checks passed. The authenticated leave/rejoin and concurrent-request fixture is checked in but could not run in this environment because Docker invocation returned `EPERM`.

### UX.6 immersive active arena

Added the Layout B battlefield-first shell, interactive initiative and inspection, tactical movement dragging, explicit move targeting, reserve cards, and contextual action, log and GM panels. Existing tactical execution, saved encounter commands, dice replay, sandbox and results paths remain in use. Authenticated acceptance is pending.

### UX.6.1 combatant rendering and compact mobile HUD

Fixed battlefield tokens disappearing between hovers and removed the CSS question-mark marker from reachable tiles. Restored readable configured terrain, compact zoom controls, mobile initiative portraits and a two-row action bar with accessible action economy indicators.

### UX.7 battle results and adventure journal

Added illustrated saved and local results, read-only final combatant cards, structured command counters, the ordered timeline and explicit progression availability. Added campaign-scoped journal search, outcome filters, sorting, pagination and direct results navigation.

### UX.7.1 results consistency and accessible combat actions

Stabilized archive width and campaign navigation, enlarged historical portraits, added final lineup statistics and readable event titles, and made Pokémon and trainer actions directly accessible above the turn HUD.

### UX.7.2 encounter management and navigation

Added a dedicated Battle destination, shared explicit creation, paged saved encounters with counts, and contextual versioned lifecycle controls. Replaced the old fragment and mount-driven create links.

### UX.7.3 combat quality of life

Added actionable readiness rows, encounter-scoped hostile target memory and viewport-anchored scenery on campaign and archive screens.

### UX.8 GM interface

Added the campaign GM control center, server-scoped encounter overview and activity preview, encounter-specific bestiary, read-only party oversight, supported DM settings and exact live HUD drawer entry. Added a transactional settings guard for active and paused encounters. Displayed creator ownership and safe removal denial. Durable encounter removal remains blocked pending approved archive persistence. UX.8 awaits authenticated acceptance.

### UX.8.1 encounter archiving

Added a history-preserving migration and authorized archive and restore for eligible encounter creators. Added the GM Archived view and Battle management navigation, server-side gameplay guards and archived preparation polling. Verified the migration against the complete phase chain in disposable PostgreSQL 17. Authenticated acceptance remains pending.

### UX.9 final usability and polish

Improved short-screen battlefield editing and live map fit, saved-encounter return navigation, refresh and reconnect feedback, keyboard access to Battle Settings and slow-response polling. Extended the browser fixture matrix, archive and role regressions, and handoff for authenticated acceptance.

## RF.1 baseline stabilization

- Separated saved battle, sandbox and recovery entry. Fixed solo saved setup falling into the prototype builder and restored authorized saved reads for inactive campaigns.
- Added versioned solo roster, opponent, battlefield and start controls. Preserved multiplayer readiness and authorization, and rejected commands on multiplayer encounters with missing lobbies while keeping their reads available.
- Added SSR and browser regression coverage. Corrected G42 to require configurable shared storage access permissions.

## RF.1.1 invitation discoverability

- Added Invite Players to the campaign Party panel for eligible owners, GMs and players. The invitation dialog shares the existing form and explains closed policies.
- Added an opt-in, loopback-only Test Trainer sign-in using the current NextAuth database adapter. Added a rollback-only browser and database integration test.

## RF.2 Checkpoint B

Added the gated v2 Pokémon-only engine with versioned JSONB snapshots, stable initiative and independent turns, paid switching and deployment, and non-destructive fainted replacement. Retained v1 application behavior and added mixed-model storage and deterministic comparison fixtures. [Results](implementation/RF2B-Versioned-Combat-Checkpoint.md)

## RF.2 Checkpoint C

- Integrated versioned saved combat, ownership, readiness, lifecycle events and historical results on the existing encounter JSONB.
- Added Pokémon-only preparation, team ownership, next-round entry, replacement and deployment controls.
- Following owner manual acceptance, made all ordinary persistent encounters Pokémon-only, including creation from Headquarters, Battle encounters and GM Center.
- Verified authenticated solo and multiplayer routes against disposable PostgreSQL and rehearsed a mixed-model restore. [Results](implementation/RF2C-Integrated-Combat-Checkpoint.md)

## Local RF.3 Checkpoint B working tree

- Added a transactional first-start contract, legacy start reconciliation and serialized campaign admission under B05.
- Added persistent regions, chapters, scenes, adventure visits, objectives, trainer requests and journal events. Added command revisions and saved receipts.
- Made Continue Adventure the primary headquarters action. Added role-aware GM Studio and The Lamps of Bellwater for structured and open-ended exploration.
- Verified the RF.3 SQL on disposable PostgreSQL before applying it to the local development database. Its existing accounts, roster, campaign and encounter records matched before and after. [Verification and checklist](implementation/RF3B-Campaign-Adventure-Checkpoint.md)

### RF.3B.1 adventure experience corrections

Replaced the location-card grid with a selectable route map. Added automated and GM-resolved trainer skill checks, recorded campaign skill profiles, redacted authored DCs, skill journal entries and a completion summary. Added an optional route-marker objective to newly published Bellwater. Moved early ending and open-ended completion to GM Studio. [Checkpoint report](implementation/RF3B-Campaign-Adventure-Checkpoint.md#rf3b1-adventure-experience-corrections)

### Checkpoint B owner acceptance

The owner accepted RF.3 Checkpoint B, including the visual region map, automated trainer checks, saved clue behavior and responsive skill panel.

### RF.3 Checkpoint C accepted

Added server-authoritative story, random, wild and GM adventure encounters through the existing model 2 factory. Continue Adventure now follows linked preparation, combat and results. Added the Bellwater Tower walkthrough and explicit exactly-once result settlement in the original scene.

The owner demonstrated the integrated solo and multiplayer loop. The closeout improves campaign Pokémon picker contrast, keeps dice dialog actions in reach on short screens, and lets authored encounter outcomes update the scene description while preserving prior definitions and results. The owner confirmed all RF.3 manual acceptance tests passed and authorized the local checkpoint. Full Discord OAuth remains open.
