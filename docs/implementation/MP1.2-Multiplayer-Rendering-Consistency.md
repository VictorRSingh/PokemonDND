# MP1.2 multiplayer rendering consistency

Multiplayer world presence is one authoritative Pokémon per active player. The local canvas now renders the Pokémon identified by the server's `pokemonId` at the returned position and does not create party followers at that same coordinate. Solo world play retains its travelling-party rendering. World sprite sheets use a shared 24 × 26 pixel fit box with aspect ratio preserved, preventing native 32 × 32 and 32 × 40 frames from appearing at different scales.

The inspected V2 saved-battle path already validates team ownership in `authorizeV2`, checks the active individual initiative actor in `currentActor`, and scopes reaction, reserve switching, replacement, and capture commands to the controlling team. Existing V2 and authenticated multiplayer suites cover independent turns, reactions, switching, ownership and replay. No reproducible battle state divergence was found in the inspected path; optional PvP is not enabled by this change.

Verification:

- `node tests/world-multiplayer-render.test.cjs` — PASS: authoritative Pokémon selection, solo party preservation, actual `drawBellwater` invocation with a selected pose and unavailable assets (exactly one fallback Pokémon), and aspect-preserving sprite dimensions.
- `node tests/world-roster.test.cjs` — PASS.
- `node tests/world-adventure-bridge.test.cjs` — PASS.
- `node tests/rf2b-v2-combat.test.cjs` — PASS: individual initiative, switching, reaction authority and deterministic replay checks.
- `npx tsc --noEmit` — PASS.
- `git diff --check` — PASS.
- `npx tsc --noEmit` — PASS after aligning the rendered pose list with the selected image and sprite lists.
- `node tests/mp1-world-presence-disposable.cjs` — NOT RUN: disposable PostgreSQL startup was denied by Docker socket permission (`spawnSync docker EPERM`). The existing authenticated two-profile MP1 and RF2C test evidence in `docs/implementation/MP1-Implementation.md`, `docs/implementation/MP1.1-Lobby-UX.md`, and `INTEGRATION_REPORT.md` remains prior evidence; this change was not live two-profile revalidated.

Manual acceptance checklist:

- [ ] Open one multiplayer world from two authenticated player profiles; confirm each profile and peer show one Pokémon matching the server's `pokemonId` and authoritative tile.
- [ ] Move both profiles, cross a doorway, and refresh; confirm positions reconcile without duplicate party sprites.
- [ ] Compare square and tall walk sheets and confirm their rendered heights fit the common bound without stretching.
- [ ] In a saved battle, confirm each player can act only for their Pokémon on its individual turn, the owning player controls its reaction and reserve choice, capture follows existing campaign policy, and campaign/personal records remain isolated.
- [ ] Confirm solo movement still renders the full travelling party. Optional PvP remains outside current behavior.

The focused rendering test does not establish the broader multiplayer acceptance above. Door and scene transitions, two-profile synchronization after this renderer change, initiative and reaction ownership, switching, capture, campaign/personal record isolation, and Pokémon-only playable characters remain unverified by this change. The disposable PostgreSQL/browser integration was not run because Docker startup was denied; no current two-profile browser run is claimed.
