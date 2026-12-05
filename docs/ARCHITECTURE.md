# Architecture

## Current runtime (2026-12-05)

Next.js Pages Router and the custom Next.js + Socket.IO launcher run the application. Campaign commands and persistence remain in authenticated REST handlers and services. Socket.IO carries campaign revision notices and server-authoritative world presence. Clients re-read REST projections on revision notices and use bounded recovery when disconnected.

New saved encounters use V2. Existing V1 snapshots still use the compatibility reader and command path, and the local practice sandbox uses shared combat mechanics. See the [realtime integration](implementation/MP2-Realtime-Integration.md) and [frontend migration contract](implementation/DS1-Frontend-Contract.md). The latter describes a separate-server design and does not change the current runtime.

## Historical architecture audit (2026-11-26)

The sections below describe the checkout at the November audit. See [project state](PROJECT_STATE.md) for findings and verification.

## Application and dependencies

Next.js 15.1 uses the Pages Router, React 19 and strict TypeScript 5 with the `@/*` alias. React components and global CSS use Tailwind and DaisyUI. Jotai supports client state in the character tooling. The same Next.js process serves pages and JSON APIs. NextAuth v4, the Auth Drizzle adapter, Drizzle ORM, node-postgres and Zod provide authentication, persistence and validation.

- `src/pages/app`, `src/components/character` and `src/components/pokemon` provide personal trainer and Pokémon tooling. `src/pages/campaigns` provides campaign creation, joining, administration, arena and history.
- `src/pages/api` maps URLs to handlers. `src/lib/game-api.ts` standardizes private responses, method restrictions, session checks, origin and JSON checks on writes, and API errors. Input contracts live in `src/lib/*-validation.ts` and route-local Zod schemas.
- `src/services` owns database operations. `src/engine/core` contains game rules and state transitions. `src/engine/data` normalizes and indexes local datasets. The arena browser loads master Pokémon, move and nature JSON from `public/data`. The persistence service builds and caches a server registry from the same files.
- The development Compose file runs PostgreSQL 17 on loopback port 5433 with a named volume. The Dockerfile uses Node 18 and builds/starts the Next app on port 3002. The pool reads `DATABASE_URL`. Auth reads `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` and `NEXTAUTH_SECRET`. The write-origin check uses `NEXTAUTH_URL`.

## Identity, authorization and campaign flows

Discord OAuth uses database sessions. The session callback exposes the user ID to server-side handlers and UI. `require-session.ts` protects pages. The arena additionally checks active membership and owner/DM/player access in server-side props. Personal services scope trainer and Pokémon queries to the session user. Campaign services scope records to campaign ID and use `requireCampaignMember` and `campaignPermissions`. The owner administers campaign settings and membership. DM authority depends on both membership flags and DM mode. Invite and encounter creation permissions also depend on campaign settings.

Campaign creation inserts an owner membership atomically. Owner settings updates and member changes are serialized by locking the campaign row. Invitation codes are stored as hashes. Join checks expiry, revocation, use limits, issuer eligibility, player capacity and late-join settings inside a transaction. Members can leave, be removed and be restored under eligibility rules. Personal trainers have editable Pokémon. Campaign players can create one trainer per membership or import a copy of a personal trainer and roster under the unrestricted policy. The campaign battle roster provides encounter inputs, scoped to the player's own membership in multiplayer.

## Data model and migration lineage

| Model | Ownership and constraints |
| --- | --- |
| `users`, `accounts`, `sessions`, `verification_tokens` | OAuth and database sessions. Accounts and sessions reference users. |
| `characters`, `pokemon` | Personal records. Trainer name is unique per user. Pokémon reference trainers and store sheet data in JSONB. |
| `campaigns`, `campaign_members`, `campaign_invitations` | Owner, play/DM mode, status and JSONB rules. Membership is unique per user/campaign. Invitation hashes are unique and use counts constrained. |
| `campaign_characters`, `campaign_pokemon` | One campaign trainer per membership, optional link to source personal trainer, copied Pokémon data. |
| `campaign_encounters`, `campaign_encounter_events` | Encounter status and version plus JSONB state/lobby. Events identify actor and action, can include structured details, and are unique by encounter/version. |
| `campaign_encounter_history` | Summary keyed by encounter ID for authoritative writes. Source distinguishes authoritative results from legacy records. |
| Adventure definitions and progress | Immutable campaign-scoped definitions hold scenes, typed action/dialogue JSON, objective dependency lists, and region graph. Runs store objective state and visits; campaign revision, events, and command receipts make changes persistent and replay-safe. Owner/DM authoring is enforced in `adventure-authoring`; action gates and progression are enforced in `adventure-play`. |

Drizzle schema modules are under `src/db/schema/`. The journal in `drizzle/meta/_journal.json` covers generated migrations 0000 (auth), 0001 (personal records) and 0002 (campaign foundation). Separate phase SQL adds history (6.5.9), encounters and events (7a), event details (7b), history source (7d) and lobby (7e-a). The root `phase7-database-schema.sql` is a schema snapshot that lacks encounter/event tables. The live database migration state was outside this audit.

## Encounter and combat flow

1. The arena at `/campaigns/[id]/battle` can run a local sandbox or open a saved encounter. The collection API creates and lists saved encounters. The detail API reads state and events, posts combat/setup/readiness commands and patches pause/resume/terminate.
2. `persistent-encounters.ts` constructs setup state from campaign rules and a server-generated seed. Multiplayer initializes a lobby and uses individual initiative. The engine moves setup to active on start, supports pause/resume and records terminal outcomes in completed state.
3. `persistent-combat.ts` in services locks the campaign and encounter, rechecks access, validates the expected version and loads roster-backed selections from the database. The core module applies the command using shared battle, tactical, switching, trainer and manual-resolution helpers. The service commits state and event together. Public state strips the RNG snapshot.
4. Digital rolls use persisted deterministic RNG. Physical or hybrid commands can return HTTP 202 with a pending die prompt. The browser resubmits the command and faces at the same encounter version. No combat transition commits until all required rolls resolve. Hybrid can substitute digital results.
5. Completion writes a server-derived history summary in the same transaction. The campaign history endpoint exposes up to 50 recent rows to active members. Combat results operate on encounter snapshots and have no roster writeback.

The engine covers initiative and turn resources, d20 and damage rolls, PP, selected moves and abilities, status effects, weather/terrain, movement/cover, opportunity reactions, switching/replacement, trainer attack/help/potion, and difficulty-based enemy AI. Wild AI scores legal moves using type effectiveness and target eligibility, area coverage and friendly fire, charge state, status control, healing need, defensive setup, positioning, and available action resources. Choices are deterministic for a fixed encounter snapshot. Manual rulings cover selected unsupported cases. Registered encounter kinds share the current command engine and the arena's create control requests wild encounters.

## Multiplayer coordination

The lobby maps combatant IDs to campaign membership IDs and readiness by membership. Players choose their own roster Pokémon and active or reserve deployment. Team changes clear readiness. Managers choose generated enemies and can configure setup and start. The start check requires registered trainers to be ready, at least one owned active ally and all registered owners to still be active players. Ownership controls allied turns and reserve switching. Human managers can control enemies and optionally override ownership. Automated enemy commands are manager-gated and manual rulings are disabled in automated multiplayer. The browser polls selected encounters every second while idle and uses versioned events for feedback and dice replay. Local storage holds preferences and an encounter recovery ID.

## Onboarding verification

The lockfile resolves Next.js 15.1.0, React 19.0.0, TypeScript 5.7.2, Tailwind CSS 3.4.16, NextAuth 4.24.15, Drizzle ORM 0.45.4, node-postgres 8.23.1 and Zod 4.6.7. PostgreSQL 17 is the development Compose image. The runtime version of a deployed database was unverified.

### Arena UI

`src/pages/campaigns/[id]/battle.tsx` assembles the initiative strip, tactical battlefield, movement controls, move cards, combat and dice log, DM drawer, sprite and HP displays, trainer actions and results. `src/components/campaign/MultiplayerLobby.tsx` handles trainer cards, immediate-save active/reserve selection, enemy setup and readiness. The browser owns rendering, presentation and sandbox state. Persistent commands and ownership are checked by the server.

### Rules and persistence boundaries

The local normalized rules data and `docs/engine-*.md` describe the tabletop interpretation. Confirm source provenance before extending damage, moves, abilities or conditions. Existing voluntary switching applies the first-round restriction and recall/release range. Record open cases for move-specific effects, ambiguous reactions and trainer intervention rather than borrowing video-game behavior.

The encounter takes its rules snapshot at creation. Persistent AI reads campaign difficulty during commands when no explicit encounter override applies. The AI service maps custom difficulty to normal unless an encounter override is set. Multiplayer enforces individual initiative at creation and joins act through ownership, current-turn validation and applicable DM overrides. The sandbox also supports group initiative. Encounter completion records the result and leaves both campaign and personal rosters untouched.

## UX.4 collection boundaries

`CampaignCollection` reads the campaign entry and the session-scoped campaign trainer endpoint. Both campaign views reuse `CampaignLayout` and the existing trainer creation and import component. `PokemonSheet` consumes a roster and optional presentation actions. The personal route adapts hydrated Pokémon from Jotai and supplies edit/remove controls that call only existing personal APIs. Campaign rendering supplies no personal mutation handler. The shared roster presentation reads normalized reference data and reuses the rules engine's modifier and handler lookup functions.

## UX.5 preparation interface

`MultiplayerLobby` and `PreparationMap` render only server-backed setup state. The arena remains the owner of the existing command queue, version conflicts, authoritative state, polling, lifecycle and dice replay. The lobby derives team controls from the supplied roster and ownership maps. It sends existing register, deploy, remove, ready, map, place and start operations. Map edits use the existing terrain record and starting positions. Lobby role checks guide rendering; the persistent combat service remains authoritative.

## UX.6 immersive active combat presentation

The existing arena route still owns the registry, current snapshot, versioned requests, polling, dice transaction and replay, and sandbox execution. `CombatPresentation.tsx` supplies reusable portraits, health, status labels, focus-restoring floating panels and pointer handling. The pointer adapter resolves coordinates from real board tiles and calls the existing tactical movement callback. Movement routes, initiative, target cover, status availability and reserve options are produced by the engine. A newer snapshot cancels stale drags and target selection. Setup keeps the UX.5 preparation components. Completed encounters retain the existing results and history.

| Existing operation | UX.6 location |
| --- | --- |
| Walk, swim, fly, elevation, route preview, opportunity decisions | Battlefield and Move controls |
| Zoom, fit, center, pan, range and manual area previews | Battlefield toolbar and Map controls |
| Pokémon moves, PP, targeting and end turn | Action bar, Moves and target confirmation |
| Dash, Dodge, Disengage, trainer attack, Help and potion | More and Trainer actions |
| Voluntary switch, eligible fainted replacement | Switch and combatant inspection |
| Dice input, automatic rolls, remote replay, turn notices | Existing resolution overlay and Dice history |
| Weather, terrain effects, difficulty, manual rulings, enemy AI and override | GM drawer and battle settings |
| Saved encounter creation, recovery, explicit sandbox access, pause, resume, termination | Encounter controls and authorized GM controls |
| Current combat events, dice history, results and campaign history | Combat Log and unchanged completion view |

## UX.7 battle archive

The arena links completed saved encounters to `/campaigns/[id]/encounters/[encounterId]/results`. The existing `/campaigns/[id]/history` route is the Adventure Journal. Both use the GET-only history endpoint. Its `entry` query checks active campaign membership, then looks up the encounter and legacy summary with both campaign and encounter IDs. Unfinished encounters are rejected. Events are queried only after resolving the campaign-scoped saved encounter. The endpoint projects message, dice and combatant attribution for presentation.

The paged journal query uses a 20-record bound and searches stored encounter kind and ID, including the generic title fallback. Completed records sort by the completion update timestamp when available, with the archive record timestamp as the fallback. The journal carries search, ordering, outcome and page in its URL. Unfinished encounters retain independent resume or preparation links.

`BattleResults` uses immutable stored combatant state for HP, PP, conditions and final deployment. A normalized registry supplies species display metadata and sprite numbers. The encounter snapshots, completed summary and event stream provide the historical values. Legacy records provide only the previously saved summary and log excerpt. Performance counts count one structured command per version, grouped by combatant ID or command kind. Multi-roll output and replay do not increment the command count. The event stream does not reliably provide applied damage/healing, per-event round/turn indices or progression. The archive does not parse messages for numerical totals.

The read path never calls finalization. Existing terminal transitions record history inside the transaction with a version check and record-key conflict handling. Existing completion has no campaign HP/PP or XP writeback. Sandbox uses local state and an in-memory log, with no archive request or campaign progression.

## UX.7.2 battle management

`/campaigns/[id]/encounters` reuses the campaign shell. Its bounded overview reads `GET /api/campaigns/[id]/encounters?overview=1&page=0`. Counts are grouped server-side across saved campaign encounters. The paged cards use safe status, kind, timestamps, battlefield, readiness counts and lifecycle eligibility. The pre-existing collection GET response remains available to the arena and headquarters.

`CreateEncounter` uses the existing collection POST with the wild preset. The server rechecks active membership, encounter-creation permission and campaign lifecycle, then snapshots existing rules. Success navigates to the exact setup ID in `/campaigns/[id]/battle?encounter=<id>`. The old `encounter=new` route redirects to Battle without creating. In-flight and uncertain requests are guarded in the tab and survive refresh where session storage is available. Ambiguous responses require an explicit review of the latest list. The server does not implement a cross-tab idempotency key.

The management page sends the existing versioned PATCH to the exact encounter. Permission comes from the current owner, authorized GM or solo-creator lifecycle policy. Pause and resume follow existing state rules. Confirmed cancellation and end use terminate, preserve historical records and invoke existing completion. The journal remains the entry point for completed battles.

### GM control center

`/campaigns/[id]/gm?section=…` uses the existing campaign shell and checks session plus active owner/DM access on the server. The six sections share the existing encounter creation and dialog components. Bestiary uses normalized species data and setup commands. Party reuses the existing battle-roster policy through a manager-gated, read-only API. Multiplayer saved rosters remain limited to the requesting trainer's existing scope. The active encounter preview presents the supported encounter deployment, readiness, HP and activity projection.

The encounter collection supports bounded, manager-only `overview=gm`, with actual counts and a boolean ownership projection computed from session and encounter creator. Detail `preview=gm` returns a bounded activity tail and requires manager access. Ordinary battle polling keeps its existing contract. Campaign mode and difficulty mutations retain owner authorization and take the campaign-first lock before checking active or paused encounters. Setup difficulty overrides keep the existing versioned command and explicit inheritance.

The live link includes the exact saved ID and a server-authorized `gm=1` drawer hint. The drawer is bounded by the existing battlefield section. Live opponent AI uses the existing scheduler. Starting position and terrain edits remain in preparation. Cancellation uses the existing versioned termination command. See [decisions](DECISIONS.md) for removal constraints.

### UX.8.1 encounter archive

The phase SQL migration `migrations/ux-8.1-encounter-archive.sql` adds nullable `archived_at` and `archived_by`, a lifecycle constraint, and a partial index for operational campaign listings. The actor reference uses account deletion SET NULL. Archive metadata is independent of combat state. The existing encounter PATCH endpoint accepts `archive` and `restore` with `expectedVersion` and `expectedUpdatedAt`. The service authenticates active membership, creator ownership and management permission under the existing campaign-first and encounter-second locks. It writes only archive metadata and the row update timestamp. The combat snapshot version, lobby, events and completion history remain intact. Repeating a request for the already-authorized current archive state returns the authoritative row.

Operational lists filter archived encounters at the database. The manager-only archive view is reachable from GM Encounters and Battle management. HQ, Battle management and GM lists refresh through existing HTTP requests with stale-response guards. Exact Battle URLs observe archive revisions separately from combat versions and show a read-only notice while archived. Completed results and Adventure Journal queries retain their existing historical scope.

### UX.9 Battle synchronization and presentation

A mounted persistent Battle polls its exact encounter with one read request in flight. Cleanup aborts in-flight reads when leaving the encounter or entering an existing busy state. Responses are checked against the current campaign and encounter, then processed using existing combat version and independent archive revision checks. Transient errors retain the last confirmed state and announce reconnecting. GM and Battle lists retain prior confirmed data after refresh errors. GM archive view rows are scoped by campaign, page and archive selection. Preparation and HUD fit use the available viewport dimensions. These are client changes and continue to use the existing services, APIs and engine.

## RF.1 saved battle entry

The battle page selects saved, sandbox, recovery or unavailable entry in server props. Only explicit sandbox initializes local seeded state. Saved entry fetches the campaign-scoped encounter before mounting the arena, validates returned identity and revision, and aborts stale reads on route change. Inactive-campaign SSR bypasses sandbox initialization and displays saved state read-only. Archived battles retain archive and results navigation.

Solo setup uses SoloPreparation with roster registration, deployment, generated opponents and the shared PreparationMap. Start uses the existing versioned command endpoint. Multiplayer still uses MultiplayerLobby. Campaign mode and saved lobby presence now serve different purposes. A multiplayer record without a lobby exposes recovery guidance and fails closed for combat and lifecycle writes under the existing campaign-first transaction lock. GET and archive rules remain compatible with existing records. An uncertain write or revision conflict triggers a scoped authoritative read and never automatically resends the command.

## RF.1.1 invitation and local sign-in boundaries

Headquarters and campaign administration use the same Invitations component and campaign invitation APIs. The shared campaign invitation policy supplies creation availability to the UI and the existing issue and redemption services. Permission and capacity checks remain server-side. Campaign lifecycle still owns the eventual start timestamp.

The /dev-login page and /api/auth/dev-login endpoint require development mode, ENABLE_DEV_LOGIN=true and a matching loopback NEXTAUTH_URL, Host and connection peer. A same-origin POST creates a one-hour session for the fixed existing Test Trainer row through the existing Drizzle adapter. The response sets a host-only HttpOnly SameSite=Lax cookie, with Secure and the NextAuth secure prefix under HTTPS. Discord configuration and campaign membership checks are unchanged.

## RF.2 engine model boundary

The immutable JSONB `state.modelVersion` selects the rules contract. The row and snapshot revision guard mutations separately. `src/services/encounter-model.ts` checks the row identity, lifecycle and revision against the stored snapshot, then removes the seed from client projections. V2 snapshots own team membership. The multiplayer lobby stores v2 readiness and derives its client ownership map from the snapshot.

All ordinary persistent creation surfaces use the same campaign POST and authorized factory, which writes model 2 for new rows. The encounter service locks campaign then encounter, rechecks active membership and authorizes existing snapshots under their stored model. V2 snapshot writes, entry and dice events, and completion history share the transaction. Role-gated setup and saved reads use the existing campaign routes. The battle page uses v2 preparation and deployment controls around the shared arena. V1 snapshots retain trainer actors and their original rules. Sandbox remains local v1 practice. [Checkpoint C source and verification](implementation/RF2C-Integrated-Combat-Checkpoint.md)

## RF.3 design proposal

Campaign availability and the first gameplay start are separate. The proposed shared campaign progress cursor resolves Continue Adventure from the current visit and exact encounter link. Existing saved encounters retain their model, identity and history. [Domain and lifecycle design](implementation/RF3A-Campaign-Lifecycle-Checkpoint.md#proposed-domain-and-persistence-boundaries)

## RF.3 campaign adventure at Checkpoint B

Campaign availability lives in the existing campaign row. The first successful Begin Adventure and the first authorized direct battle launch share the campaign lock used by invitations and seat changes. Start classification reads validated legacy snapshots and launch events when the timestamp is unknown. The additive progress row anchors one current run and visit, with immutable authored versions, scope constraints and a separate revision. World state, journal events and idempotent receipts commit under the campaign lock. [Lifecycle and scope](implementation/RF3B-Campaign-Adventure-Checkpoint.md#lifecycle-and-b05)

The protected Pages Router adventure handlers read or validate commands, then delegate to `adventure-read`, `adventure-store`, `adventure-lifecycle`, `adventure-authoring` and `adventure-play`. Continue Adventure is a read-only, repeatable-read projection. It can describe existing encounter identities while encounter creation and settlement remain on their existing RF.2 paths. The navy-and-gold campaign shell serves headquarters, Adventure, Bag, Journal and GM Studio. [Persistence and routes](implementation/RF3B-Campaign-Adventure-Checkpoint.md#persistent-world)

### Checkpoint B owner acceptance

Checkpoint B is owner-accepted. The linked encounter relations and resolver provide the boundary for Checkpoint C. Accepted automated adventure skill checks use the server d20. Manual choice for automated adventures belongs to RF.5.

### RF.3 linked encounter transaction

The adventure campaign lock guards occurrence discovery, preparation and settlement. The typed scene action and discovery event pin the generation template. The existing scoped link and encounter factory connect one prepared battle to that visit. The Continue Adventure projection reads its lifecycle and exact encounter ID. The terminal battle snapshot remains the result authority. An explicit world command consumes its revision once and persists the authored victory effect and journal return. [Integration report](implementation/RF3C-Integrated-Adventure-Checkpoint.md)


## Move execution architecture (MoveManager)

See [MoveManager architecture and extension workflow](implementation/MoveManager-Architecture.md) for the current move registry, resolver families, custom move definitions and behavioral parity process. The public battle API and persisted encounter contracts remain unchanged.
