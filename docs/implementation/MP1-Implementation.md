# MP1 multiplayer overworld foundation

MP1 adds shared Pokemon movement and presence to the supported Bellwater live map for active multiplayer campaign players. It leaves adventure revisions, quest actions, travel, NPCs, encounter creation, combat and rewards under their existing routes and authorization rules. In multiplayer, approaching a quest, NPC, service or encounter marker displays a clear message that those actions remain unavailable on the 2D map. Local doors only change the presence area's map and do not mutate the adventure.

## Entry and state

The existing world entry is available when the published Bellwater profile is active and the viewer is a player with a healthy owned campaign Pokemon. A player without an eligible roster is sent to campaign Pokemon management. Unsupported maps and campaign modes continue to use the standard adventure screen. Paused, completed, ended, encounter and results states remain on their existing adventure/battle routes.

Presence is stored by campaign, run, visit and active campaign member. The selected Pokemon ID may come from the member's confirmed lobby leader; the service verifies it against that member's own healthy campaign roster and falls back to the first eligible owned Pokemon. Trainer identities are never world avatars. Other players are rendered as labeled Pokemon with an image fallback and short position interpolation.

`GET /api/campaigns/:id/world-presence` establishes or refreshes the caller's presence and returns only active players in the current visit. `POST` accepts one direction step or a nearby local door key. It never accepts a player/member identity, campaign/run/visit scope, area, or coordinate from the client. The service derives the user and campaign membership from the authenticated session, checks the active campaign and Bellwater run/visit, and validates ownership, map boundaries, traversable tiles, sequence, movement rate and other players' occupied tiles. The campaign row is locked before the per-campaign movement lock. Presence writes do not increment the shared adventure revision.

Polling runs every 1 second. Presence expires after 12 seconds without a poll; a player can rejoin the same active visit from a safe spawn. Movement accepts no faster than one step per 150 ms. A lobby can hold up to 10 players, so idle clients issue about one request per second each; continuously moving clients can add up to 6.7 step requests per second each. Poll responses include the active visit's player list, so response size grows linearly with the number of players. This is a bounded polling MVP with about one second of peer update latency, plus request and render time. It does not require a hosted transport or paid API. The tradeoff is more database reads than a persistent socket; the current campaign cap bounds the number of pollers.

## Persistence and rollout

`migrations/mp1-world-presence.sql` is an additive phase migration. It creates an expiring presence table with campaign/run/visit/member/trainer/Pokemon foreign-key scope and map coordinate checks. It also adds the composite unique index needed to enforce Pokemon ownership in the presence relation. The Drizzle schema mirrors those constraints. The existing Drizzle journal contains the generated base schema only; RF3+ features use phase SQL outside that journal, so MP1 follows that established convention and does not add a journal entry.

The migration was applied only to temporary PostgreSQL databases created by the MP1 test runner. It has not been applied to any configured or player database. Apply the phase SQL only after the intended database's existing journal and phase lineage have been confirmed. To roll back this isolated phase, drop `adventure_world_presence` and then `campaign_pokemon_scope_unique`; no existing Pokemon or adventure rows are rewritten.

## Verification

Dependencies were installed with `npm ci` in this worktree. The MP1 runner creates temporary PostgreSQL databases, applies the checked-in migration lineage plus MP1 SQL, seeds the test account, exercises two authenticated Chrome profiles, and stops the container afterward.

- `npx.cmd tsc --noEmit` — PASS. PowerShell blocks the `npx.ps1` shim in this environment; `npx.cmd` runs the same locked TypeScript compiler.
- `git diff --check` — PASS.
- `node tests/mp1-world-presence-disposable.cjs` — MP1 portion PASS. Two independent authenticated browser sessions joined the same Bellwater run, saw each other's labeled Pokemon, moved with WASD, reconciled to server positions, and saw the peer interpolation. API checks passed for both clients moving, selected owned Pokemon, spoofed identity and visit scope, stale sequence, over-rate movement, blocked boundary and occupied tile, stale presence rejoin, foreign campaign, revoked membership, paused campaign and ended run.
- `node tests/world-roster.test.cjs` and `node tests/world-adventure-bridge.test.cjs` — PASS. Roster ownership and health projection plus existing solo adventure bridge and battle navigation remain green.
- The same runner executed `tests/world-modal.integration.cjs` against a second disposable database. The activity-panel checks passed for expanded default, 70% default opacity, saving 42% through a reload, restoring 70%, and keyboard movement isolation. Existing solo joystick movement and the initial responsive world checks also passed. The later battle-modal layout assertion fails at **844×390** with `Modal must leave world visible 844x390`, the already documented separate landscape sizing failure. That assertion remains intact and the combined runner exits nonzero for it.

The authenticated integration validates the API and real browser render/movement path. It does not replace owner review on the live application or cover a full human campaign session with real Discord OAuth.

## Manual acceptance

1. Use a disposable active multiplayer campaign with two player accounts, each with at least one healthy campaign Pokemon. Publish and begin a supported Bellwater adventure, confirm both lobby selections, and open the same world in separate browser profiles.
2. Confirm each browser shows the other player's Pokemon and player label. Move both with WASD/arrows and the mobile joystick; check peer updates arrive within roughly one poll interval and local movement corrects after server rejection.
3. Try walking into walls and the other Pokemon's tile. Approach a doorway and verify the local area transition. Approach a quest, NPC, healing or encounter marker and verify the explicit unavailable-action message; use the existing adventure route for those actions.
4. Refresh and rejoin the same visit. Close one browser for more than 12 seconds and verify its Pokemon disappears. Revoke that player's membership or pause the campaign and confirm movement stops and their presence is no longer returned.
5. Confirm solo Bellwater movement, controls, saved adventure actions and standard battle routes retain their existing behavior.

## Integration notes

The owner should review the migration and UI before integration. Keep it additive, apply it only through the established migration process, and retain the existing 844×390 modal sizing failure as a separate follow-up. No MP2 interactions, live migration, deployment, push or merge were performed.

For a previously stored `rpg-activity-opacity` value of 15 that came from the old automatic default, remove that value in the browser console with `localStorage.removeItem('rpg-activity-opacity')`, then reload. Explicit saved choices are retained.
