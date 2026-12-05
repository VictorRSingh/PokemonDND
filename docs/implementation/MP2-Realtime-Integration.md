# MP2 realtime UI integration

## Implemented

- Connected multiplayer lobby, shared adventure, Bellwater presence, and saved combat to `useRealtime`. Solo adventure polling and sandbox combat remain on their existing paths.
- Multiplayer lobby and adventure screens subscribe to campaign-scoped invalidations and re-read their current authenticated REST projections. Saved combat re-reads its exact encounter and retains the version check before accepting state.
- Bellwater joins the server-derived campaign/run/visit room. It accepts movement snapshots only for the currently displayed run and visit. Connected movement sends the existing direction/door intent over Socket.IO; when disconnected, the hook uses the existing REST presence POST. An uncertain socket acknowledgement is never retried automatically.
- Healthy multiplayer lobby/adventure/world/combat screens do not poll. The hook runs the existing resync callback at five-second intervals during an outage, stops after six attempts, and prevents overlapping resync calls. Heartbeats only refresh world presence.
- Bellwater re-joins its authoritative world room when the displayed run/visit changes. The hook rejects delayed snapshots from a prior visit and movement acknowledgements older than the latest accepted snapshot. Combat notice deduplication keys include the encounter internally, so one encounter's higher version cannot suppress another encounter's lower version.
- Lobby, adventure command/lifecycle/definition, encounter creation/lifecycle/archive, and battle REST handlers publish scoped revisions after their authoritative service call has committed. The events contain campaign, scope, and revision only. REST remains the mutation authority.
- Added `scripts/dev-realtime.sh` as the local entry point for the existing custom Next.js + Socket.IO server. It requires the exact local `NEXTAUTH_URL` and defaults `PORT` to 3000. No dependency manifest or pinned regression runner was changed.
- Added a focused source contract test for campaign/visit checks, bounded outage recovery, no healthy multiplayer polling, REST authority, post-service invalidation, and the custom launcher.
- Added `tests/realtime-three-profile.fixture.mjs`, a disposable three-identity fixture for session admission, personalized world scope, independent encounter revision ordering, and reconnect resync. It uses injected fixture session tokens and an in-memory authority, not database-backed NextAuth sessions.

## Verification

- `node tests/realtime-ui-wiring.test.cjs` — PASS.
- `node --check tests/realtime-three-profile.fixture.mjs` — PASS.
- `node tests/multiplayer-lobby-ui.test.cjs` — PASS.
- `node tests/world-adventure-bridge.test.cjs` — PASS.
- `node tests/world-multiplayer-render.test.cjs` — PASS.
- `npx tsc --noEmit` — PASS.
- `git diff --check` — PASS.
- `node --import tsx tests/realtime-server.loopback.mjs` — BLOCKED before test execution because this environment denies loopback bind (`listen EPERM: operation not permitted 127.0.0.1`).
- `node --import tsx tests/realtime-three-profile.fixture.mjs` — BLOCKED at the same loopback bind before fixture assertions. The fixture syntax check passed; no socket or session result is claimed.
- No Docker database or browser session was started. A real three-profile NextAuth/database fixture and the requested authenticated browser runtime acceptance are not verified here. The existing three-identity loopback fixture uses injected test authentication and must not be represented as a database-session test.

## Manual acceptance still required

- [ ] Launch with `NEXTAUTH_URL=http://127.0.0.1:3000 PORT=3000 ./scripts/dev-realtime.sh` and a disposable migrated database.
- [ ] Use three distinct authenticated profiles in one multiplayer campaign; confirm campaign isolation, one personalized `own` avatar per client, and the current run/visit scope.
- [ ] Confirm movement interpolation, occupied-tile rejection, sequence rejection, disconnect/rejoin from committed position, and no duplicate move after an uncertain acknowledgement.
- [ ] Confirm lobby readiness/start and adventure-to-encounter-to-results transitions refresh from REST revisions without healthy polling; verify encounter version/turn authority on each client.
- [ ] Confirm bounded REST resync during socket outage and stop after recovery or the retry bound.
- [ ] Repeat the supported solo path and confirm its behavior remains intact.

## Changed files

See the implementation diff for the exact source and test paths. Package files, pinned regression runners, database contents, credentials, and Git metadata were not changed.
