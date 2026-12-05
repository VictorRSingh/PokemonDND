# Three-profile multiplayer acceptance handoff

Checkpoint: 2026-12-05. Scope is local development acceptance preparation only. No production system, shared database, secrets, Git metadata, remote, deployment, or push was accessed.

## Work and evidence

- `tests/realtime-three-profile.fixture.mjs` now loads the server TypeScript module using the repository's installed TypeScript compiler and resolves its `@/lib/realtime-protocol` alias. It now exercises three independent fixture profiles, actual Socket.IO acknowledgements, simultaneous non-colliding moves, occupied-tile collision rejection, unauthenticated connection rejection, and reconnect position resync while measuring acknowledgement latency. This is a fixture adapter, not NextAuth or PostgreSQL authentication.
- `node --check tests/realtime-three-profile.fixture.mjs`: PASS.
- `node tests/multiplayer-lobby-ui.test.cjs`: PASS; setup retry behavior, host/guest readiness and two-player gate.
- `node tests/realtime-ui-wiring.test.cjs`: PASS; campaign/visit guards, bounded recovery, REST authority and post-commit invalidation.
- `npx tsc --noEmit --incremental false`: PASS (exit 0).
- `git diff --check`: PASS.
- `node tests/realtime-three-profile.fixture.mjs`: BLOCKED before server startup because this environment denies loopback binds (`listen EPERM: operation not permitted 127.0.0.1`). The expanded fixture has not produced runtime evidence here.
- `node tests/run-health-disposable.cjs persistent`: BLOCKED (`spawnSync docker EPERM`). No PostgreSQL container was started; authenticated DB/browser flows were not run.

## Coverage status

| Acceptance area | Evidence in this checkout | Status for this checkpoint |
|---|---|---|
| Lobby setup, host start, guest readiness | Existing authenticated solo/co-op browser+DB report dated 2026-12-04; local UI regression passed | Prior host acceptance recorded; not rerun here |
| Three independent profiles | Expanded Socket.IO fixture | Prepared, runtime blocked by loopback policy |
| Movement collision and simultaneous clients | Expanded fixture; separate earlier two-client loopback coverage exists | Prepared, runtime blocked |
| Socket.IO acknowledgements and reconnect | Expanded fixture with measured ack timer and authoritative resync assertion | Prepared, runtime blocked |
| World → battle → world | Existing story/lifecycle integration harnesses and browser suite inventory | Not run in this environment |
| Authorization | Fixture-auth realtime loopback coverage; prior authenticated browser/DB reports | Current live authenticated check not run |
| Capture and rewards | RF.4B opt-in disposable acceptance harness and suites; prior host report dated 2026-12-04 records three DB suites passing in isolated containers | Not rerun here; this run is Docker-blocked |
| Solo regression | Prior authenticated solo lobby acceptance report dated 2026-12-04; local lobby UI test passed | Prior host acceptance recorded; not rerun here |
| Latency | Fixture measures simultaneous Socket.IO ack duration with `performance.now()` | No value available because loopback execution is blocked |

Prior host report evidence is historical and is not represented as a result from this checkpoint. The reports identify three separate browser profiles for RF.4B ownership/progression and two for lobby acceptance. A single three-profile authenticated browser journey spanning the full requested coverage is still outstanding.

## Owner signoff and release handoff

Owner action is required to provide an approved host/runtime with loopback enabled, Docker daemon access, cached/available `postgres:17-alpine`, and Chromium. Run the disposable PostgreSQL harnesses only against the harness-created loopback containers. Then run the three-profile authenticated browser journey for lobby setup, start/readiness, movement collision and concurrent movement, Socket.IO ack/reconnect, world-to-battle-to-world, authorization, capture/rewards and solo regression; retain command output, profile separation evidence, container cleanup evidence, and measured latency. Have independent QA review the full diff and results. Owner signoff is required on the resulting runtime acceptance and release readiness before any release action. No release action is authorized by this handoff.

Manual acceptance checklist for that host run:

- [ ] Create three independent authenticated profiles; verify only host can configure/start and each eligible guest can ready its own party.
- [ ] Start a multiplayer adventure, verify simultaneous non-colliding moves commit, colliding destinations reject without state mutation, and stale/replayed commands reject.
- [ ] Record actual Socket.IO acknowledgement latency; disconnect/reconnect one profile and verify its authoritative avatar position and world visit resync.
- [ ] Travel from world into battle and back to world; verify authorization at every transition.
- [ ] Exercise successful and failed capture/reward paths and verify campaign records change once while personal records remain isolated.
- [ ] Repeat the solo setup/start path and confirm multiplayer gating changes did not regress solo.
- [ ] Confirm all disposable PostgreSQL containers are removed and the test run touched no shared or production database.
