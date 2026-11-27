# UX.7.2 — Encounter Management and Navigation

## Objective
Implement a dedicated campaign Battle destination, reliable encounter creation and management, and headquarters navigation fixes. Execute source changes, tests and documentation; do not stop at planning.

Repository: `E:\Coding apps\PokemonDND`; expected branch: `feat/core-rules-engine`. Use the current working tree as source of truth and preserve all existing changes. UX.7 remains under acceptance review; Phase 7E A.2 remains paused. Preserve the stable pre-UX checkpoint `6fbc90fd87febe49d4c977e820ac52e4ab0937c2`.

## 1. Inspect before changing
Read AGENTS.md and relevant PROJECT_STATE, ARCHITECTURE, DECISIONS, GAME_RULES, ROADMAP, UX_ROADMAP, PLAYER_JOURNEYS, UX_AUDIT, TESTING and CHANGELOG documents. Inspect Git status, campaign navigation, headquarters, encounter routes, creation APIs, lifecycle transitions, authorization, persistence, lobby and active HUD, journal and results routes. Review approved designs in docs/design/ (UX5 Battle Preparation, UX6 immersive HUD, UX7 Battle Results).

Observed defect: on campaign headquarters, clicking Battle in the sidebar changes the URL to `#` without opening a destination. Two saved encounters in Preparing state are visible, but no obvious new encounter action exists. Determine the actual cause; do not assume a missing API or a specific CSS/routing bug. Identify existing creation and cancellation capabilities and constraints before implementing.

## 2. Dedicated Battle page
Create or reuse a real campaign-scoped route for encounter management. Prefer `/campaigns/[id]/encounters` if compatible with the existing Pages Router and results routes; avoid conflicting with `/campaigns/[id]/battle`, which currently hosts the arena. Use existing conventions if another route is more appropriate.

Replace the dead Battle link in desktop sidebar and mobile navigation with this destination. Preserve active navigation highlighting, browser back/forward, direct URL access and refresh. Keep campaign shell and consistent navigation; do not reintroduce legacy admin panels.

Design: established navy/slate surfaces, gold primary actions, compact game-style encounter cards, clear headings and responsive spacing. Header: Battle encounters, short explanatory text, prominent New Encounter action for eligible users. Show authoritative counts for preparing and in-progress encounters; completed count only if reliably available. Group active and preparing encounters separately. Link to Adventure Journal for completed encounters rather than duplicating the journal. Provide useful loading, empty, error and retry states. Avoid unbounded queries; reuse pagination if available.

Each card should display stored encounter name (or existing fallback), lifecycle status, creation/update time when available, supported participant/readiness summary and relevant battle details. Distinguish duplicate names using stable identifiers and metadata. Use Join Battle for preparing encounters and Resume Battle for ongoing encounters, subject to existing access rules. Completed encounters link to results/journal, never to a fresh battle. Do not invent statuses or metadata.

## 3. Encounter creation
Expose a prominent Create New Encounter action on the Battle page and headquarters for authorized users, including when other preparing encounters exist, provided current lifecycle rules allow creation. If a legitimate restriction applies, explain it rather than silently hiding the action or bypassing it.

Reuse the existing authoritative persistent creation workflow, default configuration, encounter templates and difficulty rules. If an existing creation form is required, present it in a compact accessible dialog or existing route. Do not introduce unsupported configuration fields. Preserve automated and human DM modes, owner-as-trainer and GM-only configurations, campaign roster isolation and existing participant registration behavior.

On explicit creation, submit once, disable duplicate submissions while pending, handle errors with retry and navigate to the newly created encounter's existing preparation lobby using the returned encounter ID. Never select an older encounter implicitly. Do not create on page mount, refresh, back navigation or merely opening a dialog. Use existing idempotency protections where available; avoid blind retry after an ambiguous network failure. If creation support is missing or fundamentally unsafe, report the blocker rather than inventing a replacement lifecycle.

## 4. Encounter management
Provide contextual management controls only for users authorized by existing server policies. Reuse supported operations for preparing or ongoing encounters. Allow inspection of battle details without mutations. Offer cancellation/termination only if an existing authoritative operation supports the relevant state; distinguish cancel preparation from ending an active encounter. Require explicit confirmation identifying the encounter and explaining the actual consequences. Do not add hard deletion, archival states, or new cancellation semantics. Preserve completed historical records and existing finalization/progression behavior.

After a successful mutation, refresh authoritative list and counts; preserve unrelated encounters and selections. On failure, keep the original record visible and explain the error. Handle concurrent changes and stale snapshots using existing version/conflict mechanisms. Never allow a stale management action to affect another encounter. Do not expose restricted GM information to ordinary players.

## 5. Headquarters integration
Keep the existing Your Next Adventure panel and contextual join/resume behavior. Add a visible gold Create New Encounter action for eligible users even when multiple saved battles are listed, subject to actual lifecycle restrictions. Add Manage Existing Encounters or View Battles linking to the dedicated page. Preserve existing encounter chooser and details. When no encounters exist, provide an obvious creation entry point or accurate permission explanation. Avoid duplicate creation logic by sharing the action/controller with the Battle page. Preserve party, trainer, Pokémon, inventory placeholder and GM tools behavior.

## 6. Security and lifecycle boundaries
Validate authentication, campaign membership, role, encounter-to-campaign relationship and operation eligibility on the server. UI visibility is not authorization. Preserve current policies rather than granting new permissions. Test ordinary player, owner, authorized GM and unauthorized user paths. Never trust client-supplied ownership or status. Keep persistent and sandbox paths separate; no silent sandbox fallback. Preserve encounter IDs through all navigation. Do not change combat rules, initiative, movement, targeting, reactions, switching, PP, AI, action economy, readiness, active/reserve selections, polling, version handling, rewards, XP, finalization or roster synchronization. No database migrations, new lifecycle states, new infrastructure or broad refactors. Do not regress UX.7.1 action bar or results refinements if present.

## 7. Responsive and accessible design
Use consistent campaign container widths and desktop/mobile navigation. Desktop: clear header and responsive encounter cards; mobile: stacked cards and accessible primary action, no horizontal overflow or oversized sticky controls. Use semantic links for navigation, buttons for mutations, keyboard focus, dialog focus restoration, Escape dismissal, accessible status text and reduced-motion support. Do not apply mobile-only styles globally.

## 8. Automated verification
Run `npx tsc --noEmit`, `git diff --check`, existing headquarters, collection, preparation, editor, HUD, results/history and progression tests, all eight Phase 7 runners and all 14 engine/normalized-data suites (discover actual commands from repository). Add targeted tests using existing infrastructure:

- Desktop and mobile Battle navigation resolves to a real route, not `#`.
- Direct route, refresh, back/forward and active navigation state.
- Empty, preparing, active, completed and mixed encounter lists; duplicate names; accurate counts.
- Creation with zero and multiple existing preparations, respecting existing lifecycle restrictions.
- Double click/pending creation, failure and ambiguous response handling; no creation on refresh.
- Correct newly returned ID in preparation lobby; existing encounter IDs unchanged.
- Join/resume/results navigation uses correct campaign and encounter IDs.
- Authorized management and confirmation; cancellation/termination only where supported; stale or concurrent operation handling.
- Ordinary player restrictions, cross-campaign access rejection and unauthorized direct API requests.
- Existing finalization, progression, roster isolation and sandbox separation preserved.
- Headquarters creation and management entry points work in all encounter-list states.

Run browser verification at 1920, 1440, 1024, 768, 390 and 360px widths and representative desktop heights 768, 900 and 1080px. Capture headquarters and Battle page desktop/mobile screenshots. Clearly distinguish fixture verification from authenticated live testing. Do not claim raw-data audit success unless actually verified; preserve known findings.

## 9. Manual acceptance checklist
Use disposable encounters and two independent authenticated browser profiles (authorized owner/GM and ordinary player).

1. Open headquarters with the two existing preparing encounters; click Battle on desktop and mobile. Confirm actual destination and correct campaign.
2. Create a new encounter from headquarters; confirm a single new record and correct preparation lobby ID. If blocked by an existing rule, confirm accurate explanation.
3. Return to Battle page; confirm original encounters remain unchanged. Create another disposable encounter from this page if permitted.
4. Refresh and use back/forward; confirm no duplicate creation. Join each existing preparation and verify correct identity.
5. Start a disposable battle through existing readiness workflow; verify Resume Battle opens the same active encounter and existing HUD works.
6. Verify ordinary player can join/resume authorized encounters but cannot perform unauthorized creation or management; test direct URL/API restrictions.
7. If supported, cancel a disposable preparation after confirmation; verify other encounters and campaign Pokémon are unchanged. Test dismissal without mutation. Test active termination only through existing authorized flow.
8. Complete a disposable encounter; verify results and journal links, no duplicated progression and correct headquarters return.
9. Verify mobile navigation, cards, creation dialog, errors and long names at narrow widths.
10. Verify solo automated DM, human GM and GM-only configurations where available. Report untested scenarios explicitly.

## 10. Documentation and deliverables
Update UX_ROADMAP, PROJECT_STATE, ROADMAP, TESTING, ARCHITECTURE and CHANGELOG; update DECISIONS if warranted. Document root cause of dead link and missing creation entry point, actual routes, reused creation/management APIs, permissions, lifecycle restrictions, unsupported operations, modified files, test results, browser screenshots and remaining live acceptance checklist. Mark UX.7.2 implemented but awaiting manual acceptance until verified. Keep stale-participant recovery and reaction handoff separately tracked; keep Phase 7E A.2 paused.

Report deviations from this specification, blockers and any decisions requiring approval. Do not stage, commit, push, merge, deploy or migrate without explicit approval. Begin inspection and proceed directly with implementation.
