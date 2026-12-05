# DS1 — Dedicated Express server frontend contract

Status: migration design only. The current Next.js Pages Router and custom Next.js + Socket.IO process remain the only runtime. This document defines the contract for a separately created sibling server repository; it does not create that repository, switch traffic, or claim runtime acceptance. The preserved MP2 checkpoint is `b4f9933610f4`.

## Current authority and operation inventory

HTTP validation and method dispatch currently live in `src/pages/api`; authorization, persistence, and transaction boundaries live in services. Protected routes use `gameApi` and campaign permission helpers. REST remains mutation authority. Realtime world events carry server-produced presence snapshots; revision events are invalidation hints only.

| Capability | Existing HTTP operation(s) | Authority and dependencies |
|---|---|---|
| Campaign membership / lobby | `GET, POST /api/campaigns/:id/lobby` | `lobbyInput`, `getAdventureLobby`, `lobbyCommand`, active membership/role checks in `services/adventure-lobby`; successful command publishes `lobby` revision after return. Commands include configure, select (up to six Pokémon), ready and unready. |
| Adventure projection and definitions | `GET /api/campaigns/:id/adventure`, `/adventure/continue`, `/adventure/definitions` | `adventure-read`, `adventure-authoring`; campaign/run/visit-scoped views and authored definitions. |
| Adventure lifecycle | `POST /api/campaigns/:id/lifecycle` | `lifecycleInput`, `adventure-lifecycle`; begin, trainer profile, pause, resume, complete, archive and legacy-start reconciliation; campaign lock and command receipt. |
| Adventure commands | `POST /api/campaigns/:id/adventure/commands` | `commandInput`, `adventure-play`, `adventure-store`; travel, discovery, encounter link preparation/decline/settlement, choices, requests/adjudication, shop/bag, heal, finish/end. Command ID and expected campaign revision are part of the input. |
| World presence | `GET, POST /api/campaigns/:id/world-presence` | `worldPresenceCommand`, `readWorldPresence`, `moveWorldPresence`; session identity selects the actor. Move/door sequence, area, visit, occupancy, owned healthy Pokémon and tile legality are service-validated. POST also accepts leave. |
| Encounter collection | `GET, POST /api/campaigns/:id/encounters` | `listPersistentEncounters`, `encounterOverview`, `createPersistentEncounter`; owner/DM/player creation policy; campaign snapshot and version. Creation publishes `encounter` revision keyed by encounter ID. |
| Saved encounter | `GET, POST, PATCH /api/campaigns/:id/encounters/:encounterId` | `getPersistentEncounter`, `executePersistentCombat`, `changePersistentEncounter`, `setPersistentEncounterArchived`; command `expectedVersion`, campaign-first then encounter lock, permission/turn/roster authorization, deterministic faces replay, state/event/history transaction. POST accepts combat actions including start, register/deploy/place, move/reactions, attack, switch/replacement, trainer/item, capture, ready, AI and rulings. PATCH handles pause/resume/terminate and archive/restore with their version guards. Successful committed writes publish `battle` or `encounter` revisions. |
| Related campaign gameplay reads/writes | `/character`, `/progression`, `/capture-bag`, `/history`, `/gm-party` and adventure encounter adapters | Campaign trainer/Pokémon copies, progression, capture inventory, result/history and GM read projection. Keep campaign values isolated from personal trainer/roster APIs. Reuse existing services: `adventure-trainers`, `adventure-encounters`, `battle-xp`, `persistent-history`, `campaign-encounters`. |

Other campaign admin, invite, membership, leave and lifecycle routes remain separate domain operations. The Express adapter must inventory these route handlers before each domain is moved; this contract does not authorize removing or redirecting them.

### Existing realtime protocol and dependency map

`src/lib/realtime-protocol.ts` defines the current typed Socket.IO vocabulary: client `world:join`, `world:heartbeat`, `world:move`; server `world:snapshot`, `world:committed`, `scope:revision`, `realtime:disconnect`. Ack is `{ok:true,data}` or `{ok:false,error:{code,message,retryAfterMs?}}`; current stable errors are `unauthenticated`, `invalid_origin`, `invalid_payload`, `forbidden`, `stale_sequence`, `conflict`, `rate_limited`, `unavailable`, `internal`. Scopes are `lobby`, `adventure`, `encounter`, `battle`.

`src/server/realtime.ts` owns the self-hosted Next.js HTTP server, exact-origin check configuration, NextAuth database-session extraction (including chunked cookies), `requireCampaignMember`, multiplayer mode gate, and binding the existing world services. `src/server/realtime-core.ts` owns Socket.IO admission, campaign/world rooms, payload/ack shape checks, event rate bounds, membership revalidation, personalization and revision fanout. `src/server/realtime-hub.ts` is the post-commit notice seam. `src/hooks/useRealtime.ts` owns reconnect, join, heartbeat, snapshot revision guards, bounded outage resync (six attempts by default), offline REST fallback and no automatic resend after uncertain ack. UI adapters are in `BellwaterLiveSession`, `MultiplayerRoom`, lobby/adventure screens and saved battle; they re-read their existing REST projections on revision notices. `tests/realtime-server.loopback.mjs` is fixture-authority transport coverage, not a DB or browser test.

## Target boundary and canonical protocol

The Express server is an HTTP/framework adapter around the existing domain services and engine. Route adapters parse/validate, resolve a request session, invoke one service, and serialize the canonical envelope. Services retain authorization, locking and transactions. The engine remains framework- and database-independent. The server must not reimplement game rules, accept client-authored results, or mutate encounter state from socket events.

Use one versioned envelope for REST and socket acknowledgements/events:

```ts
type Request<T> = { protocol: 'pokemon-dnd.v1'; requestId: string; idempotencyKey?: string;
  campaignId: string; expectedRevision?: number; expectedVersion?: number; payload: T };
type Success<T> = { protocol: 'pokemon-dnd.v1'; requestId: string; ok: true;
  revision?: number; version?: number; data: T };
type Failure = { protocol: 'pokemon-dnd.v1'; requestId: string; ok: false;
  error: { code: string; message: string; retryable: boolean; retryAfterMs?: number;
    currentRevision?: number; currentVersion?: number } };
type Event<T> = { protocol: 'pokemon-dnd.v1'; eventId: string; campaignId: string;
  scope: 'lobby'|'adventure'|'world'|'encounter'|'battle'; revision?: number;
  encounterId?: string; data: T };
```

Every mutating operation uses an idempotency key scoped to authenticated principal + campaign + operation. Persist the key, request hash, and canonical result in the same transaction as mutation; same key/same request returns the original result, same key/different request is `IDEMPOTENCY_KEY_REUSED`. Retention must exceed the maximum supported client retry/reconnect window and be measurable/configurable. Revision/version conflicts return `REVISION_CONFLICT` or `VERSION_CONFLICT` with current authoritative numbers; clients fetch canonical state and do not automatically retry an uncertain mutation. Validation, auth, forbidden, not found, rate limit, conflict, unavailable and internal errors have stable codes; never expose exception text, SQL details, session data or secrets. Socket ack and HTTP response use the same success/failure payload shape. Socket events are at-least-once hints with unique `eventId`; consumers dedupe and fetch current authorized state. Ordering is monotonic only within the owning campaign/encounter revision stream, not globally.

The initial v1 compatibility adapter maps current REST routes and Socket.IO names to this envelope. Existing REST payloads remain accepted behind `legacyRestV0` until all clients have migrated. Existing event names remain aliases behind `legacySocketEvents`; aliases call the same service and event publisher, never a second authority. `protocolV1` enables canonical envelope per client cohort; `expressReadShadow` compares projections without serving shadow results; `expressWriteCanary` routes eligible writes to Express only after shadow parity and idempotency storage are proven. `expressPrimary` switches authoritative traffic. Flags are server-side, per operation, observable, and independently reversible. No dual writes.

## Session, ownership and transaction model

Resolve identity only from the existing secure database session cookie using the same NextAuth session semantics; never accept user/member/role identity from payloads. Require exact configured origin for browser writes and socket upgrade. Resolve active campaign membership and role on every protected HTTP operation, on socket connect, and before sensitive socket snapshot/movement; retain bounded periodic membership revalidation and immediate disconnect behavior on revocation. Do not trust campaign IDs in socket rooms until validated. A socket joins campaign scope after authorization; world room keys use server-derived campaign/run/visit IDs. Personal records are user-scoped. Campaign trainer, Pokémon, inventory, HP, XP and progression are campaign-copy scoped. Pokémon are the only playable combat characters; trainer roster shells remain available for existing trainer-owned UI/workflows. Team size remains six, initiative remains individual Pokémon initiative, switching remains an action, reserve XP, capture, checkpoints, optional PvP and permadeath retain current behavior and service policy.

Mutation order remains campaign lock first, then run/visit or encounter row lock; validate membership, lifecycle, expected revision/version and role under lock; execute domain transition; write state, event, history, idempotency receipt and revision atomically; publish socket invalidation only after commit. Preserve deterministic dice replay and serializable encounter state. Socket movement delegates to `moveWorldPresence`; encounter commands delegate to `executePersistentCombat`. No database schema change is in this migration contract. Any future idempotency persistence must first be separately designed against existing receipts and approved migration procedures; DS1 must not add schema.

## Frontend adapter boundary

Keep React components unaware of Express, Socket.IO package types and session cookies. Introduce a typed `CampaignTransport` adapter with `readLobby`, `commandLobby`, `readAdventure`, `commandAdventure`, `readWorld`, `moveWorld`, `listEncounters`, `readEncounter`, `commandEncounter`, and lifecycle/history methods. Adapter validates `protocol`, campaign/encounter identity and monotonic revision/version, maps canonical errors to current user-facing behavior, and provides the existing bounded reconnect/read fallback. Components continue to own presentation and local interaction state only. Socket subscriptions deliver invalidation or world snapshots; lobby/adventure/encounter payloads are refreshed via authorized reads. Do not mount transport listeners as a gameplay rules path. Sandbox remains local and separate.

## Migration sequence and rollback

1. Freeze this contract and add independent envelope/type fixtures with legacy compatibility cases. No server code or schema changes in DS1.
2. In the authorized sibling repository, extract transport-neutral request/response types and a compatibility adapter; run these fixtures plus existing UI/wiring suites against Next unchanged.
3. Extract route adapters domain-by-domain (read-only projections first, then lobby/adventure, then world presence, then encounter reads, then mutations). Import the same `src/services`/engine behavior through a deliberate package boundary; do not fork or copy gameplay authority. Maintain same-origin session behavior and current REST URLs until clients are ready.
4. Enable `expressReadShadow`: compare response identity, permissions, revision/version, result and event counts in sanitized metrics; do not log payload secrets or return shadow output. Require zero unexplained mismatches over the agreed observation window and representative all-role coverage.
5. Enable per-operation write canary only with idempotency and transaction parity evidence; verify replay returns identical result and no duplicate event/history/reward. Increase cohort by measured steps; stop automatically on elevated 4xx/5xx, conflict mismatch, transaction rollback or latency SLO breach.
6. Move socket handshake and world presence, then invalidation publication, to Express while preserving event aliases and REST fallback. Verify reconnect, revocation, campaign isolation and current run/visit scope.
7. Switch primary reads/writes per operation, then retire aliases only after client telemetry shows zero legacy calls for the agreed window and rollback rehearsal succeeds.

Rollback: disable `expressPrimary`/canary per operation, return reads and writes to existing Next API handlers, retain canonical client adapter (it can target legacy endpoints), and rejoin socket from authoritative REST snapshot. Never attempt reverse dual writes or replay uncertain writes automatically. Compare idempotency receipt and event history before any operator-directed retry. Keep Next routes and existing service code deployable through the observation window.

## Engine extraction map

Extraction is mechanical boundary work only; preserve source paths and semantic ownership in the integration checkout until the sibling repository is authorized. Do not duplicate implementation or migrate a subset of move data.

| Current files/areas | Target package boundary | Constraints / proof |
|---|---|---|
| `src/engine/core/index.ts`, `src/engine/index.ts` | `@pokemon-dnd/engine` public exports | Preserve public signatures and sandbox/server call paths; no Express/Next/DB imports. |
| `src/engine/core/combat-model.ts`, `encounter.ts`, `battle.ts`, `adventure.ts`, `adventure-encounter.ts`, `multiplayer.ts`, initiative/movement/targeting/completion modules | Core serializable domain and deterministic transitions | Keep v1/v2 snapshot compatibility, Pokémon-only playable combatants, six-member teams, individual initiative, switch action, capture, optional PvP/permadeath and reserve XP semantics. |
| `src/engine/core/moves/**`, `src/engine/core/compiled-*-moves.ts`, `src/engine/core/*moves.ts`, `src/engine/data/**` | Move rules, resolver families, normalized catalog and registry | Carry all **673** source moves and their definitions/capability metadata intact. Do not mark a move complete merely because registered. Preserve deterministic dice replay. |
| `src/engine/core/dice.ts`, `d20.ts`, `combat-ai.ts`, `environment.ts`, rules/effects modules | Rules, random source interface, environment and AI | Randomness remains injected/recorded where replay requires; no transport dependency. |
| `scripts/test-engine.mjs`, `scripts/test-move-automation.cjs`, `scripts/check-worker-batch.cjs`, `scripts/validate-*.mjs`, `tests/move-*.test.cjs`, `tests/rf2b-v2-combat.test.cjs` | Engine-owned regression suite | Keep pinned runner contents/coverage; run identical suites against extracted package and compare results. Existing 14 engine suites remain mandatory; retain all move automation, parity/hash and smoke runners without resetting baselines. |

Do not treat `src/lib` wholesale as engine: HTTP schemas, auth, database projection and transport belong in adapters/services; only domain types or pure validators that have no framework/service imports may move after dependency audit. Extraction order: inventory imports; move pure data/types; move core with path-compatible exports; run compiler and all pinned engine runners; only then point service imports at package exports. The server migration must not alter any move definition or regression runner.

## Acceptance gates DS2–DS8

| Gate | Measurable exit criteria |
|---|---|
| DS2 — protocol/types | Canonical REST/socket request, ack, event and error schemas compile in both clients; fixtures cover valid/invalid envelopes, version mismatch, replay key reuse, duplicate event IDs and legacy mappings. No Next runtime change. |
| DS3 — auth and reads | Every protected read matches existing active-member/role visibility across owner, DM, player, former member and unauthenticated cases; 100% route inventory has an adapter or documented exclusion; no identity supplied by client is trusted. |
| DS4 — lobby/adventure | Host-only configuration/start and guest readiness rules, host roster fingerprint invalidation, command replay, campaign/run/visit scope and solo behavior pass existing suites plus authenticated disposable acceptance. |
| DS5 — encounter authority | V1 and V2 read/write fixtures preserve snapshots; stale versions reject; command, event and history commit/rollback atomically; same idempotency replay creates no second event, capture, XP award or history row; move/engine regressions all pass, including 673 catalog integrity and pinned runners. |
| DS6 — world/socket | Three distinct authenticated profiles on isolated PostgreSQL/browser runtime; same-origin enforcement, membership revoke, room isolation, simultaneous movement/collision/sequence replay, reconnect resync and measured ack latency. Fixture-only sockets do not satisfy this gate. |
| DS7 — shadow/canary and rollback | Zero unexplained shadow mismatches in all role/domain cases; canary has explicit traffic denominator, error/conflict/latency thresholds, idempotent replay evidence and a rehearsed per-operation rollback with no duplicate state/events/rewards. |
| DS8 — primary and retirement | All agreed acceptance journeys pass on Express primary (solo and multiplayer; checkpoints, six-slot trainer roster shells, individual turns, switch action, reserve XP, capture, optional PvP/permadeath); no legacy traffic for agreed observation period; rollback remains executable until signoff. |

Every gate records exact command, commit, environment class, fixtures/profile count, pass/fail and artifacts. Fixture authority is labeled fixture authority. Real PostgreSQL, authenticated multi-browser, production, deployment and schema acceptance must never be inferred from type, unit, loopback-fixture or shadow checks alone.

## MP2-F remediation evidence and unresolved acceptance

The preserved checkpoint `b4f9933610f4` contains MP2-F changes from its parent: `src/server/realtime-core.ts` hardens final-argument ack recognition, ack-less event handling, malformed argument rejection, per-event bounds and caught service failures; `src/services/adventure-lobby.ts` and `src/lib/adventure-lobby.ts` add current-selection fingerprint enforcement so an edited playing-host roster cannot launch stale readiness; `tests/realtime-server.loopback.mjs` adds ack-less/malformed-event and continued-traffic cases; `tests/adventure-lobby.integration.cjs` adds stale-host-selection/reconfirmation/concurrent-start assertions. `docs/implementation/MP2-QA-Remediation.md` records the original QA wording was absent and maps A–E with limits.

The recorded MP2-F verification is source/test evidence, not a runtime pass: focused UI/wiring tests and TypeScript passed per that report; the authenticated lobby runner stopped at its explicit disposable-DB opt-in guard. The report's loopback command was blocked before assertions with `listen EPERM`. This worker independently attempted `node --import tsx tests/realtime-server.loopback.mjs` on 2026-12-05 and observed the same `listen EPERM: operation not permitted 127.0.0.1`, exit 1. Therefore no loopback pass is claimed here. The three-profile loopback fixture uses injected fixture authority and in-memory state; it is not a NextAuth session or real PostgreSQL test. Real PostgreSQL and three-browser acceptance remain unverified. Do not treat the prior 2026-12-04 host reports for separate RF.4B/two-profile lobby work as MP2-F acceptance.

## Manual acceptance checklist

- [ ] Three independent authenticated browser profiles on a fresh loopback-only disposable PostgreSQL DB: create/configure room; host and guests select/readiness; stale host roster edit blocks launch until reconfirmed.
- [ ] Verify six-Pokémon party limits, individual initiative, switch costs an action, reserve XP, capture and checkpoint/reload behavior against campaign copies only.
- [ ] Exercise optional PvP and permadeath policies in explicitly configured disposable campaigns; verify disabled/default behavior remains unchanged.
- [ ] Trigger the same idempotency key twice and a same-key/different-body conflict; verify one state transition, event, history row and reward only.
- [ ] Revoke a profile during a socket session; confirm access is closed and another campaign/run/visit cannot observe its events.
- [ ] Interrupt after an uncertain acknowledgement; reconnect and read authoritative state before any user-directed retry.
- [ ] Confirm rollback from canary to existing Next handlers preserves the latest committed encounter/world state and does not duplicate events or rewards.

## Changed files and verification in this task

Changed file: `docs/implementation/DS1-Frontend-Contract.md` only. No code, schema, package, runner, credential, database, production system, sibling repository or Git metadata was changed. Contract fixtures were not added because no new server code/types are in scope; DS2 owns those independent fixtures.

Checks: initial `git status --short --branch` was clean on `integration/mp2-combined-20261205`; `git show b4f9933610f4` confirmed the checkpoint and its six-file MP2-F remediation diff. `npx tsc --noEmit` — PASS (exit 0). `node tests/realtime-ui-wiring.test.cjs` — PASS. `node tests/multiplayer-lobby-ui.test.cjs` — PASS. `node --check tests/realtime-server.loopback.mjs` and `node --check tests/realtime-three-profile.fixture.mjs` — PASS. `git diff --check` — PASS. `node --import tsx tests/realtime-server.loopback.mjs` — BLOCKED before assertions with loopback bind `EPERM` (exit 1). The authenticated adventure-lobby runner and real PostgreSQL/three-browser acceptance were not run; no such acceptance is claimed.
