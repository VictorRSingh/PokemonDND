# MP2 gameplay and room flow implementation

## Scope and baseline

Implemented the gameplay and service side of the multiplayer room flow on top of preserved playtest checkpoint `1cf5584` (`Preserve local multiplayer playtest fixes and test trainer support`). The initial worktree was clean. The checkout's existing `INTEGRATION_REPORT.md`, MP1/MP1.1/MP1.2 reports, Bellwater live and modal notes, and adventure-lobby implementation were reviewed before editing.

The user-facing sequence remains three screens: create a private multiplayer lobby, configure the host room and confirm its destination, then invite/ready/start in the shared room. The destination helper still re-reads committed state on retries; its existing UI test covers a publish that succeeds followed by a failed configure and confirms the retry does not publish a duplicate.

## Changes

- Added a campaign-lobby `select` command that saves the playing host's owned, healthy party without marking the host Ready. Start treats the host as ready only when that saved selection is still valid. Guests must explicitly Ready. The lifecycle service re-reads the lobby under the existing campaign transaction lock, preserving the two-active-player minimum and rejecting invalid or stale teams. A non-playing host is not a player and needs no party. Readiness is derived from the latest selection and ready-state events, current roster fingerprint, destination revision, and campaign settings fingerprint.
- The room explains that the host's Start confirms readiness and exposes the saved host party for edits. The lobby UI's launch count follows the server rule.
- Kept the Bellwater map mounted through multiplayer discovery, preparation, readiness, combat, results, and recovery. The existing `WorldEncounterModal` embeds `SavedBattle` and `BattleResults`, so refresh/rejoin continues to derive the saved encounter and result from the adventure link. Removed the multiplayer client redirect to `/adventure` for a world state that the live-world predicate does not support.
- Non-playing multiplayer managers can enter the shared Bellwater view as spectators without loading a player roster or creating presence; their shared actions still pass through manager authorization. Player world presence remains restricted to player accounts.
- Kept shared multiplayer discovery, preparation and result settlement under manager authority in the HTTP service. Solo authorization is unchanged. Existing individual Pokémon initiative, team ownership, arena props, saved state, and result/reward settlement remain on their existing V2 paths.
- Added a starter claim affordance for an existing empty campaign trainer only when the campaign's progression policy offers starters. It calls the existing authenticated progression endpoint, which enforces campaign membership, offered species, fresh campaign trainer, empty roster, and one claim. No public development grant or personal-record mutation was added.

## Realtime integration boundary

This change does not implement or assume a transport API. `BellwaterLiveSession` continues to use its current HTTP reads and writes. When the separate realtime hook and typed events are integrated, attach event-driven refresh/invalidation to the session's existing `refresh`/`reload` path for adventure revision changes and to presence updates for movement. Keep HTTP commands as the authoritative fallback and preserve command IDs, expected revisions, encounter versions, and permission checks. Do not treat a transport event as authorization or as a second gameplay mutation.

Movement latency has not been profiled in this milestone. The preserved playtest changes to local movement interpolation and the existing multiplayer presence path remain in place; this change does not claim the latency issue is resolved.

## Verification

- Independent repair-attempt rerun: `node tests/multiplayer-lobby-ui.test.cjs` — PASS, including publish/configure retry without duplicate destination and the host party/guest readiness UI state.
- Independent repair-attempt rerun: `node tests/world-adventure-bridge.test.cjs` — PASS, including live-world support for saved multiplayer encounter and result states.
- Independent repair-attempt rerun: `node tests/world-multiplayer-render.test.cjs` — PASS, authoritative Pokémon rendering and solo party preservation.
- Independent repair-attempt rerun: `npx tsc --noEmit` — PASS (exit 0).
- Independent repair-attempt rerun: `git diff --check` — PASS.
- `node tests/rf3b-adventure.integration.cjs` — NOT RUN: the runner exited before database setup because `RF3B_VERIFY_DISPOSABLE_DB=true` and the documented empty disposable `rf3b` PostgreSQL target were not configured. No database or credentials were accessed. The separate `tests/adventure-lobby.integration.cjs` assertions were updated for host party selection without Ready, but were not executed through that authenticated database harness.

Repair-attempt verification: `node tests/adventure-lobby.integration.cjs` was invoked and stopped at the harness's explicit opt-in guard (`RF3B_VERIFY_DISPOSABLE_DB=true` is required). No database was contacted. The authenticated harness still provisions only host and guest profiles; a runnable three-profile fixture and the requested full three-client gameplay acceptance evidence are not present in this checkout. This remains an unresolved acceptance blocker, not a passing test claim.

No three-profile authenticated PostgreSQL/browser proof was run. Consequently create/join, guest readiness, host start, causeway travel, same persisted discovery and battle on three clients, Pokémon selection/turn ownership, result settlement, return-to-world refresh, and unauthorized start/roster mutation remain acceptance work. Do not mark MP2 runtime acceptance complete from the focused unit/UI tests alone. No database mutation, production action, commit, push, or deployment was performed.

## Changed files

- `src/components/campaign/BellwaterLiveSession.tsx`
- `src/components/campaign/CampaignCharacter.tsx`
- `src/components/campaign/MultiplayerRoom.tsx`
- `src/lib/adventure-lobby-input.ts`
- `src/lib/bellwater-live.ts`
- `src/lib/multiplayer-lobby-ui.ts`
- `src/services/adventure-lobby.ts`
- `src/services/adventure-play.ts`
- `src/services/adventure-read.ts`
- `tests/adventure-lobby.integration.cjs`
- `tests/multiplayer-lobby-ui.test.cjs`
- `tests/world-adventure-bridge.test.cjs`
- `docs/implementation/MP2-Gameplay.md`

## Manual acceptance checklist

- [ ] With three distinct authenticated profiles on a disposable PostgreSQL database, create a multiplayer room, configure/publish/confirm Bellwater once, invite two player accounts, and populate an empty guest campaign trainer using only an offered starter where policy allows.
- [ ] Select a valid host party without pressing Ready; ready both guests and verify Start launches. Verify a playing host with no valid party cannot launch, a non-playing DM host needs no party, one active player cannot launch, and an unauthorized member cannot start or mutate another roster.
- [ ] Travel to the causeway as the authorized manager and confirm all three clients, including a non-playing DM if used, refresh into the same persisted visit. Discover and prepare one encounter; confirm all clients show the same saved battle modal rather than `/adventure`.
- [ ] Confirm each player selects only owned Pokémon and can act only for their team on its individual initiative turn. Confirm shared encounter transitions are manager-controlled.
- [ ] Resolve the encounter, verify the saved result and exactly-once reward/capture behavior, return to Bellwater, then refresh/rejoin each profile and confirm no duplicate encounter or reward.
- [ ] Repeat the supported solo path and verify its lobby, map, saved combat, results, and return behavior remain functional.
