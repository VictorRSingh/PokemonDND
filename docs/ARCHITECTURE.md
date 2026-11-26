# Architecture

This describes the local checkout audited on 2026-11-26. See [project state](PROJECT_STATE.md) for findings and verification.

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

Drizzle schema modules are under `src/db/schema/`. The journal in `drizzle/meta/_journal.json` covers generated migrations 0000 (auth), 0001 (personal records) and 0002 (campaign foundation). Separate phase SQL adds history (6.5.9), encounters and events (7a), event details (7b), history source (7d) and lobby (7e-a). The root `phase7-database-schema.sql` is a schema snapshot that lacks encounter/event tables. The live database migration state was outside this audit.

## Encounter and combat flow

1. The arena at `/campaigns/[id]/battle` can run a local sandbox or open a saved encounter. The collection API creates and lists saved encounters. The detail API reads state and events, posts combat/setup/readiness commands and patches pause/resume/terminate.
2. `persistent-encounters.ts` constructs setup state from campaign rules and a server-generated seed. Multiplayer initializes a lobby and uses individual initiative. The engine moves setup to active on start, supports pause/resume and records terminal outcomes in completed state.
3. `persistent-combat.ts` in services locks the campaign and encounter, rechecks access, validates the expected version and loads roster-backed selections from the database. The core module applies the command using shared battle, tactical, switching, trainer and manual-resolution helpers. The service commits state and event together. Public state strips the RNG snapshot.
4. Digital rolls use persisted deterministic RNG. Physical or hybrid commands can return HTTP 202 with a pending die prompt. The browser resubmits the command and faces at the same encounter version. No combat transition commits until all required rolls resolve. Hybrid can substitute digital results.
5. Completion writes a server-derived history summary in the same transaction. The campaign history endpoint exposes up to 50 recent rows to active members. Combat results operate on encounter snapshots and have no roster writeback.

The engine covers initiative and turn resources, d20 and damage rolls, PP, selected moves and abilities, status effects, weather/terrain, movement/cover, opportunity reactions, switching/replacement, trainer attack/help/potion, and difficulty-based enemy AI. Manual rulings cover selected unsupported cases. Registered encounter kinds share the current command engine and the arena's create control requests wild encounters.

## Multiplayer coordination

The lobby maps combatant IDs to campaign membership IDs and readiness by membership. Players choose their own roster Pokémon and active or reserve deployment. Team changes clear readiness. Managers choose generated enemies and can configure setup and start. The start check requires registered trainers to be ready, at least one owned active ally and all registered owners to still be active players. Ownership controls allied turns and reserve switching. Human managers can control enemies and optionally override ownership. Automated enemy commands are manager-gated and manual rulings are disabled in automated multiplayer. The browser polls selected encounters every second while idle and uses versioned events for feedback and dice replay. Local storage holds preferences and an encounter recovery ID.

## Onboarding verification

The lockfile resolves Next.js 15.1.0, React 19.0.0, TypeScript 5.7.2, Tailwind CSS 3.4.16, NextAuth 4.24.15, Drizzle ORM 0.45.4, node-postgres 8.23.1 and Zod 4.6.7. PostgreSQL 17 is the development Compose image. The runtime version of a deployed database was unverified.

### Arena UI

`src/pages/campaigns/[id]/battle.tsx` assembles the initiative strip, tactical battlefield, movement controls, move cards, combat and dice log, DM drawer, sprite and HP displays, trainer actions and results. `src/components/campaign/MultiplayerLobby.tsx` handles trainer cards, immediate-save active/reserve selection, enemy setup and readiness. The browser owns rendering, presentation and sandbox state. Persistent commands and ownership are checked by the server.

### Rules and persistence boundaries

The local normalized rules data and `docs/engine-*.md` describe the tabletop interpretation. Confirm source provenance before extending damage, moves, abilities or conditions. Existing voluntary switching applies the first-round restriction and recall/release range. Record open cases for move-specific effects, ambiguous reactions and trainer intervention rather than borrowing video-game behavior.

The encounter takes its rules snapshot at creation. Persistent AI reads campaign difficulty during commands when no explicit encounter override applies. The AI service maps custom difficulty to normal unless an encounter override is set. Multiplayer enforces individual initiative at creation and joins act through ownership, current-turn validation and applicable DM overrides. The sandbox also supports group initiative. Encounter completion records the result and leaves both campaign and personal rosters untouched.
