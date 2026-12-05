# MP2 networking milestone

## Scope and status

This milestone adds a same-origin Socket.IO server, typed transport protocol, a standalone React hook, and a loopback transport test. It does **not** wire the hook into the Bellwater map, lobby, adventure, encounter, or battle UI. HTTP polling is still used by current gameplay pages until the separate integration work adopts this contract. No end-to-end gameplay integration is claimed.

The runtime uses the existing Socket.IO 4.8.4 packages. The custom Node server hosts the Next.js Pages Router request handler and Socket.IO on the same HTTP server. It reserves Socket.IO upgrades for `/api/realtime/socket.io` and forwards other upgrade paths to Next.js (including development HMR). This is a self-hosted Node process, not a Next serverless/API-route singleton. It requires `NEXTAUTH_URL` so it can enforce the existing exact same-origin write policy.

## Authentication, scope, and authority

- The Socket.IO handshake requires an `Origin` whose origin exactly equals `NEXTAUTH_URL` and a valid existing NextAuth **database session**. The server calls `getServerSession` with the incoming cookie, including NextAuth chunked cookies; it never accepts a user/member ID from the client.
- The handshake `campaignId` is validated as a UUID. The server resolves the active membership through `requireCampaignMember` and admits only multiplayer campaigns. Revoked membership is checked again every 15 seconds and before a world snapshot or movement through the existing world-presence service.
- Authenticated sockets join `campaign:<id>`. Bellwater presence joins the narrower `world:<campaign>:<run>:<visit>` room using run and visit IDs returned by the authoritative service. Client payloads cannot select a room, visit, area, position, identity, roster owner, or combat result. Campaign connections are capped at 30 per process.
- World movement calls `moveWorldPresence`, retaining its campaign-first lock, membership and visit checks, owned healthy Pokémon validation, blocked-tile and occupied-tile checks, 150 ms server movement interval, and per-member sequence guard. The socket layer adds a per-connection bound of 40 movement requests per five seconds. Invalid commands never reach the service.
- World snapshots expose only the current selected avatar projection already exposed by MP1: player label, one selected Pokémon label/number, area, position, and sequence. `own` is personalized for each recipient. The socket layer never sends a private roster, session, cookie, token, or client-authoritative combat outcome.
- Persistent battle and adventure mutations remain on their current authorized REST services. In particular, `executePersistentCombat` keeps its campaign-then-encounter row locks, active-membership check, expected encounter version, V2/legacy team authorization, and transactional encounter/event/history write. Realtime carries only invalidation hints for those state changes; it has no generic gameplay command event.

Disconnect removes the socket from its rooms and clears its membership timer. World presence uses MP1's 12-second expiry so a short reconnect can recover the committed tile; reconnect joins again and receives a new authoritative snapshot. This keeps transport disconnect cleanup separate from a game mutation.

## Transport contract

The exported event and payload types live in `src/lib/realtime-protocol.ts`.

| Direction | Event | Payload and behavior |
| --- | --- | --- |
| Client → server | `world:join` | No payload. Ack returns current `WorldSnapshot`; creates or refreshes the caller's server-derived presence. |
| Client → server | `world:heartbeat` | No payload. Ack refreshes presence and returns a fresh snapshot. Presence only; it does not advance an adventure or encounter revision. |
| Client → server | `world:move` | `{ kind: 'move', sequence, direction }` or `{ kind: 'door', sequence, key }`. One validated movement intent; ack is the committed snapshot. |
| Server → client | `world:snapshot` | Authoritative join/heartbeat snapshot, personalized per member. |
| Server → client | `world:committed` | Immediate broadcast after an accepted movement, personalized per recipient. Each avatar carries its own command sequence. |
| Server → client | `scope:revision` | `{ campaignId, scope, revision }`, where scope is `lobby`, `adventure`, `encounter`, or `battle`. This only says cached data may be stale. |
| Server → client | `realtime:disconnect` | `{ reason: 'membership_changed' | 'campaign_unavailable' }` before a server-initiated close. |

Successful acknowledgements are `{ ok: true, data }`; failures are `{ ok: false, error: { code, message, retryAfterMs? } }`. Stable error codes are `unauthenticated`, `invalid_origin`, `invalid_payload`, `forbidden`, `stale_sequence`, `conflict`, `rate_limited`, `unavailable`, and `internal`. Internal exceptions are not returned to clients. A stale or uncertain movement result must be reconciled from the next snapshot; the client must not automatically replay a mutation.

The snapshot `revision` currently projects the greatest per-avatar movement sequence in that snapshot. It is a convenient snapshot marker, not a durable room counter. Movement correctness relies on each avatar's persisted `sequence`. Scope notice revisions come from the authoritative REST service that owns the relevant lobby/adventure/encounter version. `publishRevisionNotice(campaignId, scope, revision)` drops duplicate or older notices within this server process. A reconnect or server restart always requires an authoritative REST/snapshot read; notices are never persistence.

### Example hook integration

`src/hooks/useRealtime.ts` is intentionally standalone. A later UI task can mount it on a campaign surface and retain its existing REST reader/writer as the bounded fallback:

```tsx
const realtime = useRealtime({
  campaignId,
  enabled: isMultiplayer,
  onWorldSnapshot: snapshot => setWorld(snapshot),
  onRevision: ({ scope }) => refreshExistingRestProjection(scope),
  // A GET to /api/campaigns/:id/world-presence, at most six times per outage.
  onFallbackSync: async () => refreshExistingWorldPresence(),
  // Used only when the socket is already disconnected. Keep the existing
  // authenticated POST /api/campaigns/:id/world-presence and its response checks.
  onMoveFallback: async intent => postExistingWorldPresence(intent),
});

// On key input, use the next server sequence. Never send coordinates/identity.
const result = await realtime.move({ kind: 'move', sequence: world.self.sequence + 1, direction: 'right' });
if (!result.ok && result.error.code === 'stale_sequence') await realtime.joinWorld();
```

The hook sends a socket presence heartbeat every four seconds while connected. It does not poll gameplay state while the socket is healthy. On disconnect, the optional read-only fallback runs every five seconds and stops after six attempts; reconnection performs `world:join` and resynchronizes. The normal REST mutation fallback is opt-in and only used when the socket is already disconnected. A timed-out socket ack is not automatically resent because its outcome may be uncertain. The existing API remains authoritative for both fallback operations.

The later integration task should subscribe to `scope:revision`, then re-fetch from the exact existing campaign REST endpoint and preserve its current stale-response/version guards. Server services can import `publishRealtimeRevision` from `src/server/realtime-hub.ts` and call `publishRealtimeRevision(campaignId, 'battle', committedEncounter.version)` only after the authoritative service transaction commits. The process-global hub is a no-op when the custom realtime server is not running, so existing REST-only operation remains valid. Do not send encounter state, roster contents, dice outcomes, lobby ownership, or adventure actions over the invalidation event.

## Local launch and verification

From the repository root, after dependencies are present, run the self-hosted development app with:

```sh
NEXTAUTH_URL=http://127.0.0.1:3000 PORT=3000 node --import tsx src/server/realtime.ts
```

Use a local `DATABASE_URL` and `NEXTAUTH_SECRET` configured for the intended development database. The server binds to `127.0.0.1` by default; set `REALTIME_HOST` when the self-hosted process must bind another interface. This command does not apply migrations. `NODE_ENV=production` starts the same custom server against a prior Next build. The existing `npm run dev` remains unchanged and does not start Socket.IO. For integration, add `tsx` as a direct runtime dependency (the lock currently includes 4.23.15 transitively through Drizzle Kit) and propose `"dev:realtime": "tsx src/server/realtime.ts"` plus `"start:realtime": "tsx src/server/realtime.ts"`. That makes the launcher explicit and available when production installs omit development dependencies. `package.json`, its lockfile, and pinned runners were not edited here.

The executable transport test is:

```sh
node --import tsx tests/realtime-server.loopback.mjs
```

It starts an ephemeral loopback HTTP server and three independent Socket.IO clients with distinct fixture identities. It covers unauthenticated, wrong-origin and wrong-campaign rejection; room identity; personalized snapshots; invalid client identity/coordinate fields; bounded heartbeat requests; immediate committed broadcast; collision; stale sequence and replay; stale revision-notice suppression; reconnect and authoritative tile recovery. It prints measured local movement acknowledgement time. Its fixture authority is deliberately not a substitute for the actual database session, migration, route, UI, or gameplay-service path.

Verification from this checkout:

- `npx tsc --noEmit` — PASS.
- `git diff --check` — PASS.
- `node --check tests/realtime-server.loopback.mjs` — PASS.
- `apiError` maps sequence, expired-presence, and changed-device conflicts before the generic HTTP 409 branch, so authoritative replay conflicts map to `stale_sequence`.
- `node --import tsx tests/realtime-server.loopback.mjs` — BLOCKED before the test cases on the latest run; the sandbox denied `127.0.0.1` bind with `listen EPERM`.
- `node tests/mp1-world-presence-disposable.cjs` — BLOCKED before database setup; Docker access returned `spawnSync docker EPERM`.

In this Codex sandbox, the loopback test was blocked at `server.listen` with `EPERM` on `127.0.0.1`; therefore no Socket.IO timing or transport result is claimed. Run the exact command above on a host that permits loopback binds. The isolated MP1 database/browser suite (`node tests/mp1-world-presence-disposable.cjs`) was also attempted and stopped before creating a container: Docker returned `spawnSync docker EPERM` for `/var/run/docker.sock`. No database, migration, or fixture was created by that attempt. Rerun it on a host with the documented disposable Docker runtime, then perform the multiplayer acceptance below with separate sessions and a disposable database. Do not use a configured player database. QA must not accept the milestone as end-to-end verified from the loopback fixture or TypeScript result alone.

## Manual acceptance after UI integration

- [ ] Launch the custom server with a disposable database and two or three authenticated independent player sessions; confirm same-origin connection and reject an altered Origin.
- [ ] Open one Bellwater campaign/run/visit in all sessions. Confirm each sees only the current selected avatar and each recipient sees exactly one `own` avatar.
- [ ] Move simultaneously. Confirm input submits an intent, committed positions arrive without HTTP polling, collisions and stale/replayed sequences reject, and each REST snapshot can resynchronize after refresh/reconnect.
- [ ] Revoke one test member and confirm the socket closes after membership revalidation; confirm a short disconnect retains the committed tile and expired presence is removed by the existing 12-second policy.
- [ ] Publish a test lobby, adventure, encounter, and battle revision after their REST transactions. Confirm only same-campaign connected members receive scoped revision notices and clients refresh through their existing REST authorization/version checks.
- [ ] Disconnect the socket and confirm bounded GET fallback plus the existing REST movement POST work; reconnect and confirm the client stops fallback and does not resend an uncertain command.
- [ ] Confirm private rosters, cookies/session tokens, and combat outcomes never appear in socket payloads. Verify solo and non-Bellwater routes continue using existing behavior.

## Files and limits

Changed files: `src/server/realtime.ts`, `src/server/realtime-core.ts`, `src/server/realtime-hub.ts`, `src/lib/realtime-protocol.ts`, `src/hooks/useRealtime.ts`, `tests/realtime-server.loopback.mjs`, and this report.

No new gameplay invalidation producer is wired in this milestone because those transaction services are assigned to the later integration owner. The custom server launch has not been exercised against a real NextAuth database session here. The loopback listener is blocked by the sandbox policy; host-run transport evidence, disposable PostgreSQL authentication/migration evidence, and all two/three-session UI acceptance remain outstanding. No package files, lock files, shared gameplay/UI files, migrations, databases, secrets, Git metadata, commits, pushes, or deployments were changed.
