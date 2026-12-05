# MP2 QA remediation

Checkpoint: 2026-12-05, accepted local base `aeb27ab55a23`. This is corrective work only. Existing gameplay and transport changes are preserved. The assignment references five blocked QA verdicts and A–E findings, but their full report text was not present in this checkout or supplied with the task. The reconciliation below maps the five requested priority areas and records that limitation; independent QA should attach the original A–E wording when available.

## A–E reconciliation

| Finding | Status | Implementation and evidence |
|---|---|---|
| A. Socket event callback, payload, rate-limit and error safety | Fixed in source; runtime unverified | `src/server/realtime-core.ts` now recognizes only a function in the final event argument, ignores ack-less calls safely, rejects extra/missing event arguments with `invalid_payload`, and retains per-event rate limits and caught service failures. `tests/realtime-server.loopback.mjs` adds ack-less join/move, malformed join/heartbeat/move, and continued-traffic assertions alongside invalid intent, replay, collision, heartbeat limit and healthy peer movement. The loopback test did not execute: `node --import tsx tests/realtime-server.loopback.mjs` failed before assertions with `listen EPERM: operation not permitted 127.0.0.1`. No runtime claim is made. |
| B. Playing host launch after roster edit | Fixed in source; DB regression unverified | `src/services/adventure-lobby.ts` now exposes `selectionCurrent`, computed from the current eligible selection fingerprint and configuration fingerprint. Host Start-as-ready requires it; guest readiness still requires the ready event. `tests/adventure-lobby.integration.cjs` now covers an eligible but edited host roster, failed start, reconfirmation, second fingerprint invalidation, and serialized concurrent start (one success, one conflict). The authenticated test stopped at its existing explicit guard: `Error: Explicit disposable database integration opt-in is required.` No database was contacted. |
| C. Session identity, campaign/run/visit isolation, revoke, reconnect, movement, polling/fallback, post-commit invalidation | Source-level review only; runtime unverified | Reviewed `src/server/realtime.ts`, `src/server/realtime-core.ts`, `src/hooks/useRealtime.ts`, `src/components/campaign/BellwaterLiveSession.tsx`, `src/server/realtime-hub.ts`, and the REST service producers. The integration already uses same-origin NextAuth `getServerSession`, active campaign membership, service-derived run/visit snapshots, authoritative world movement, bounded outage resync, no uncertain resend, and revision notices after service calls return. The three-profile fixture uses injected authority, not DB sessions. `node tests/realtime-ui-wiring.test.cjs` passed. No new defect was reproducible from source review, and no live session behavior is claimed. |
| D. Disposable three-profile PostgreSQL/browser journey and solo regression | Unverified / blocked | The existing `tests/realtime-three-profile.fixture.mjs` is loopback Socket.IO with injected fixture authentication and in-memory state; existing browser DB harnesses provision two profiles. They do not prove the requested three-authenticated-profile PostgreSQL/browser journey or full shared encounter/reward flow. Loopback was denied (`listen EPERM`); Docker/browser acceptance was not run. See host-run requirements below. |
| E. Findings reconciliation, evidence and handoff | This report added; source checks pass, runtime blockers remain | This report records exact commands and results and explicitly separates source and aggregate tests from runtime evidence. Original QA report files were not found by the repository search. Independent QA review remains required. |

## Verification run in this checkout

- `node tests/realtime-ui-wiring.test.cjs` — PASS: “Realtime UI wiring, campaign/visit guards, bounded recovery, REST authority and post-commit invalidation contracts passed.”
- `node tests/multiplayer-lobby-ui.test.cjs` — PASS: “Room setup: failed configuration retries existing destination, confirmed room remains unchanged PASS”; “Multiplayer lobby UI/state: three-step flow, retry-safe destination, host party readiness, guest readiness and two-player gate PASS.”
- `node tests/world-adventure-bridge.test.cjs` — PASS: “World bridge: travel, discovery, preparation, revision preservation, role/state gates and exact battle navigation passed.”
- `node tests/world-multiplayer-render.test.cjs` — PASS: “Multiplayer world rendering selects the authoritative Pokémon; solo party remains; sprite frames use consistent aspect-preserving bounds PASS.”
- `node --check tests/realtime-server.loopback.mjs` — PASS.
- `node --check tests/adventure-lobby.integration.cjs` — PASS.
- `node tests/adventure-lobby.integration.cjs` — BLOCKED before DB access by explicit `RF3B_VERIFY_DISPOSABLE_DB=true` opt-in guard.
- `node --import tsx tests/realtime-server.loopback.mjs` — BLOCKED before test cases: `listen EPERM: operation not permitted 127.0.0.1`.
- `npx tsc --noEmit --incremental false` — PASS (exit 0).
- `git diff --check` — PASS (exit 0).

Focused UI and wiring tests are source/fixture evidence. They are not browser authentication, PostgreSQL transaction, or multi-client runtime evidence. No test is represented as proving more than it actually exercised.

## Host-run acceptance instructions

The worker sandbox denies loopback binding and Docker. The controller must run the following only on an approved isolated host with Docker, Node dependencies, Chromium, and no live database credentials configured. The current harnesses do not compose into the required three-profile journey; controller/runtime work must extend the disposable harness rather than treat either fixture authority or the two-profile DB suite as proof.

1. Create a disposable PostgreSQL instance from the repository's documented migrations, bound only to loopback, with an empty database and three distinct test users. Use a random throwaway `NEXTAUTH_SECRET`. Confirm the DB name, host, user, and empty campaign/session counts before starting the app. Do not point `DATABASE_URL` at any shared or production service.
2. Start the local custom server with `NEXTAUTH_URL=http://127.0.0.1:3000`, the disposable `DATABASE_URL`, the throwaway `NEXTAUTH_SECRET`, `PORT=3000`, and `./scripts/dev-realtime.sh`. Keep browser origins exactly `http://127.0.0.1:3000`.
3. Run the transport fixture with `node --import tsx tests/realtime-server.loopback.mjs`; expect three independent fixture clients, rejected missing/invalid events without disconnect, heartbeat rate-limit response, invalid/replayed intent rejection, collision rejection, healthy peer traffic, reconnect from committed state, and printed ack latency. This remains fixture-only evidence.
4. Run `RF3B_VERIFY_DISPOSABLE_DB=true DATABASE_URL=postgresql://<throwaway-user>:<throwaway-password>@127.0.0.1:<mapped-port>/rf3b NEXTAUTH_SECRET=<random-throwaway-value> node tests/adventure-lobby.integration.cjs` only against a freshly migrated, empty disposable `rf3b` DB with the required `dev-test-trainer-001` fixture row. Expect the existing owner/guest lobby checks plus the added stale-host-selection and concurrent-start assertions. Stop and remove only the disposable container afterward.
5. Extend the browser fixture to three separate browser profiles authenticated as three distinct users. Assert lobby create/configure/invite/readiness/start; host party edit and reconfirmation; synchronized simultaneous movement, collision, measured latency and reconnect; shared causeway visit; one persisted encounter rendered in the modern modal; individual Pokémon turn ownership/reactions and unauthorized command rejection; capture/reward exactly once; return/reload/reconnect; and the solo path. Capture command output, browser assertions, DB identity/profile evidence, and disposable container cleanup output.

Step 4's exact runner is an existing authenticated two-profile harness, not the requested final three-profile proof. Until a three-profile browser/DB runner exists and passes, finding D remains unverified and MP2 QA remains blocked. No test should be weakened to claim acceptance.

## Changed files

- `src/lib/adventure-lobby.ts`
- `src/services/adventure-lobby.ts`
- `src/server/realtime-core.ts`
- `tests/adventure-lobby.integration.cjs`
- `tests/realtime-server.loopback.mjs`
- `docs/implementation/MP2-QA-Remediation.md`

No migrations, package manifests, pinned regression runners, databases, credentials, Git metadata, remote, or queue policy were changed.
