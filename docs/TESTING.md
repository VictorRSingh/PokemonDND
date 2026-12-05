# Testing and acceptance

## Current combat and multiplayer checks

From the repository root, with dependencies installed:

```sh
npx tsc --noEmit
node scripts/test-move-automation.cjs
node tests/realtime-ui-wiring.test.cjs
node tests/multiplayer-lobby-ui.test.cjs
node tests/world-adventure-bridge.test.cjs
node tests/world-multiplayer-render.test.cjs
```

The focused UI and wiring checks do not exercise authenticated browser sessions or PostgreSQL. The authenticated three-profile journey needs an isolated host and disposable database. See the [MP2 QA report](implementation/MP2-QA-Remediation.md) for prerequisites, prior results, and remaining acceptance work. The [realtime integration notes](implementation/MP2-Realtime-Integration.md) describe the custom local launcher.

Run commands from the repository root using the installed lockfile dependencies. The automated engine and phase checks use local fixtures and need no database or Discord setup. See [project state](PROJECT_STATE.md) for recorded results.

## TypeScript and automated checks

```powershell
git status
npx tsc --noEmit
git diff --check
node scripts/test-engine.mjs
node scripts/test-engine.mjs --core-only
node scripts/test-engine.mjs public/data
```

The default runner executes 14 validators. The individual commands below reproduce its defaults, including strict data checks. The raw dataset audit is independent.

```powershell
node scripts/validate-engine-random.mjs
node scripts/validate-engine-dice.mjs
node scripts/validate-engine-d20.mjs
node scripts/validate-engine-rules.mjs
node scripts/validate-engine-ability-scores.mjs
node scripts/validate-engine-stats.mjs
node scripts/validate-engine-encounter.mjs
node scripts/validate-normalized-pokemon.mjs public/data --strict
node scripts/validate-normalized-moves.mjs public/data --strict
node scripts/validate-normalized-abilities-natures.mjs public/data --strict
node scripts/validate-game-references.mjs public/data --strict
node scripts/validate-game-registry.mjs public/data --strict
node scripts/validate-engine-battle.mjs public/data
node scripts/validate-engine-environment.mjs public/data
node scripts/audit-game-data.mjs public/data --strict
```

```powershell
node scripts/test-phase-7a.cjs
node scripts/test-phase-7b.cjs
node scripts/test-phase-7b-completion.cjs
node scripts/test-phase-7c2.cjs
node scripts/test-phase-7d.cjs
node scripts/test-phase-7e-a.cjs
node scripts/test-phase-7e-a1.cjs
node scripts/test-phase-7e-a2.cjs
```

The Phase 7 runners transpile TypeScript in memory and cover lifecycle, combat commands, dice/preferences, authoritative history, and multiplayer policy. The separate standalone assertions can be invoked as follows. The Phase 7a standalone file needs a CommonJS TypeScript loader because its source imports are extensionless. The other standalone files take compiled paths.

```powershell
node -e "const ts=require('typescript'),fs=require('node:fs');require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);require('./tests/phase-7a.test.cjs')"
$engineOut = Join-Path ([IO.Path]::GetTempPath()) ("pokemondnd-engine-" + [guid]::NewGuid())
npx tsc --strict --skipLibCheck --target es2020 --module commonjs --outDir $engineOut src/engine/core/combat-ai.ts src/engine/core/encounter-history.ts
# Continue only if compilation succeeds.
node tests/combat-ai.test.cjs (Join-Path $engineOut 'core')
node tests/encounter-history.test.cjs (Join-Path $engineOut 'core/encounter-history.js')
```

There is no package-level test command. `npm run lint` and `npm run build` are separate checks. Run `node tests/multiplayer-lobby-ui.test.cjs` for multiplayer step labels, responsive invite placement, and client start-state checks (two ready players required, including host-only and non-playing-DM cases). Authenticated server-side lobby coverage remains in `tests/adventure-lobby.integration.cjs` and requires its disposable database harness. Record the command, commit and working-tree state, exit code and any limitations.

The readiness policy assertions also cover a two-player minimum and require every active player to have a registered, ready team. `tests/adventure-lobby.integration.cjs` exercises invite join, independent readiness, leave/rejoin readiness reset, stale concurrent ready submissions, and host-only start against a disposable database. Saved encounter commands serialize on the campaign and encounter rows; the server rejects stale encounter versions. The disposable runner may require local Docker access.

## Local integration environment

Use a dedicated local PostgreSQL database, the repository's `docker-compose.dev.yml` if appropriate, and a development Discord OAuth app. Configure `DATABASE_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `DISCORD_CLIENT_ID`, and `DISCORD_CLIENT_SECRET` in local environment configuration. Match `NEXTAUTH_URL` to the dev server origin (typically `http://localhost:3000`) and register the Discord redirect URI `http://localhost:3000/api/auth/callback/discord` for that origin. Keep credentials local. Start the app with `npm run dev` once the database is ready.

### Database migration verification

Use approval and a disposable database before applying SQL. Verify a clean provision and an upgrade with representative existing rows. The Drizzle journal covers 0000–0002. The phase SQL follows in order `phase-6.5.9.sql`, `phase-7a.sql`, `phase-7b.sql`, `phase-7d.sql`, `phase-7e-a.sql`. The root schema dump predates the latest encounter schema. Check the intended target and journal before any apply. Document manual phase application if the test database uses it.

Read-only inspection with a PostgreSQL client can use these queries after connecting to the designated database.

```sql
SELECT current_database(), current_schema();
SELECT table_schema, table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name LIKE 'campaign_%'
ORDER BY table_name, ordinal_position;
SELECT tablename, indexname, indexdef FROM pg_indexes
WHERE schemaname = 'public' AND tablename LIKE 'campaign_%';
```

Confirm snapshots, events, event details, history source, lobby JSONB, constraints and encounter/version uniqueness against the Drizzle models. Run authenticated create, reload, pause/resume and finish checks. Verify a stale write is rejected and completion leaves exactly one authoritative history row with the expected event evidence. Verify upgrade fixtures preserve existing rows.

### Discord and multiplayer verification

Use two independent browser profiles and two Discord accounts. Verify a signed-out protected page redirects, protected APIs return 401, sign-in returns to the intended page, refresh preserves the session, and sign-out removes access. Verify another account cannot read personal records or access a campaign it has not joined. Match origins when testing writes.

### Phase 7E A.2 manual acceptance

- [ ] Create a new multiplayer campaign and encounter. Join with the second account via invite and import a trainer with multiple Pokémon for each player. Use unrestricted import for this fixture.
- [ ] Verify that each player sees their own selectable roster and both see shared trainer/sprite/HP rows. Add an active Pokémon and a reserve, promote/demote, and remove a selection. At the active limit, demote first. Reopen the modal and reload both browsers to verify saved state.
- [ ] Ready each player with an active Pokémon. Edit a ready player's team and confirm that player's readiness clears, the other player's state persists, and start is blocked until the requirement is met again.
- [ ] As manager add/remove generated enemies, open the battlefield drawer, change map settings and verify both views update. Check that an ordinary player cannot perform those writes. Confirm start is gated on the required opposing team and ready players.
- [ ] Start and confirm individual initiative, authorized actor selection, reserve filtering and action rejection for an unowned actor. In human mode exercise the explicit manager override. In automated mode check manager-triggered enemy AI and ownership restrictions.
- [ ] Resolve a turn with dice and observe polling, remote playback and resulting state in the other profile. Record lag or batched playback. Refresh and reopen the encounter, verify state and history, and check a stale-version conflict with two clients.
- [ ] Record what happens if a player closes the tab, leaves or loses trainer access. Track unresolved recovery separately. Verify responsive layout, keyboard-accessible controls and modal dismissal in the agreed browser matrix.

Record evidence per item with environment and result. Browser, Discord and database acceptance require a live local integration environment.

## Phase UX.3 headquarters acceptance

Run `node tests/rpg-ui-regression.test.cjs` for the shared modal focus contract, RPG Activity Panel defaults and responsive journal/combat CSS contracts. It is a local source-level regression check; the checklist below still needs browser and device acceptance.

Run `node tests/campaign-adventure.test.cjs` for decision and URL checks, `npx tsc --noEmit`, `git diff --check`, the existing Phase 7 runners, and `node scripts/test-engine.mjs`.

Use local test accounts and a disposable campaign. Leave Phase 7E A.2 battle acceptance paused.

1. Open headquarters at about 1920, 1440, 1024, 768 and 390 px. Verify the global header and campaign rail, visible next action, readable text and no horizontal overflow. Tab through the page and repeat with reduced motion.
2. As a trainer without a campaign trainer, use Choose Your Trainer. In an unrestricted campaign import a fixture with Pokémon and confirm the showcase and previews update. Check restricted and empty-roster guidance separately. Compare the personal roster before and after to confirm it was preserved.
3. Tab to a Pokémon, open its read-only preview, press Escape and verify focus returns to the card. Check sprite fallback, level, type, and saved HP. Active or Reserve should reflect the single available battle snapshot when applicable.
4. As an owner or authorized GM, verify settings, invitations and Prepare Encounter. Check that a GM-only participant can prepare without a team. As an ordinary waiting player without creation permission, verify Check for battles and no management tools.
5. In separate browser profiles open the same setup encounter through Join Battle, refresh and compare the saved state. Repeat with active and paused encounters. A player can view a paused encounter and an authorized manager can use Resume in the arena. When multiple battles exist, choose a row explicitly. Confirm completed battles leave preparation available.
6. Open an invalid or missing saved battle link and try a protected link with a nonmember account. Verify the recovery message and headquarters link. Check that Battle sandbox opens only through its explicit path from headquarters.
7. Open Party, Inventory and Adventure Journal. Verify real member/trainer names and roles, an informational inventory state, and existing history navigation. Review the destructive actions on a disposable fixture only, including confirmation and role gating.

### UX.3.1 refinement checks

- At 390px and 768px, scroll to the last team card. Check that the opaque Home, Battle, Team, Trainer and More bar stays fixed, touch targets remain reachable, and content clears the bar and device safe area. Open More and follow Party, Inventory, Adventure Journal and Campaign information. Verify the desktop sidebar still works.
- From the next-adventure prompt and Trainer navigation, open the same onboarding dialog. Use Tab and Shift+Tab, press Escape, and verify focus returns to the control that opened it. In a disposable campaign, test Create and Import separately, including policy restrictions, fresh-trainer warning, and an unchanged personal collection.
- Check large sprite tiles, long nicknames, HP readability and the Pokémon preview dialog on touch and keyboard. Verify deployment labels reflect the saved encounter and that the duplicate text roster is absent.
- As a player, verify that GM Tools are absent. As an owner or assigned GM, check the tools available to that role and that confirmations protect existing leave/delete actions. Campaign information contains explicit sandbox access where previously available.
- In a campaign with two or more encounters, expand Battle details. Compare the displayed kind, time, status and registered combatants with the saved encounter, then verify each link and refresh target the same battle. An inaccessible link should show the recovery message.

## Phase UX.4 collection acceptance

Run `node tests/collection-sheet.test.cjs`, `node tests/campaign-adventure.test.cjs`, `npx tsc --noEmit`, `git diff --check`, all eight Phase 7 runners and `node scripts/test-engine.mjs`. Collection tests check selection, incomplete metadata, personal edit validation, import policies, ownership predicates and campaign-only copy writes with fixtures.

1. Sign in and open My Pokémon from headquarters. Open one Pokémon directly from the quick preview, switch through the roster, and inspect Overview, Stats, Moves and Abilities. Check real values, move expansion, unknown metadata, and first-item fallback for an invalid selection.
2. Open My Trainer. In separate disposable campaigns test unrestricted import with a selected trainer count, restricted import, and the fresh trainer warning and resulting empty team. Confirm the source personal trainer and Pokémon are unchanged.
3. Open global Trainers. Create a personal trainer and Pokémon, including the existing level, moves and ability choices. Edit HP and nickname, cancel a second edit, refresh to confirm persistence, then test confirmed removal on the disposable fixture.
4. Check 1920, 1440, 1024, 768, 390 and 360 px. Verify the campaign sidebar or bottom bar, two-column roster on narrow screens, no horizontal overflow, arrow-key tabs, visible focus, Escape and focus return for dialogs.
5. In two authenticated profiles, confirm each player sees their own collection and unauthorized changes are rejected. Return to headquarters and open the same saved encounter directly to confirm routing still works. This is collection regression coverage. Full Phase 7E A.2 acceptance stays paused.

UX.4 verification passed TypeScript, Git whitespace checks, collection and headquarters decision tests, all eight Phase 7 runners, and 14 engine and normalized-data suites. Chrome fixture checks passed at all six widths for layout, selection, keyboard tabs and missing move metadata. Signed-out HTTP checks verified the page redirects and API rejection. Live Discord sign-in, authenticated database writes and two-profile acceptance remain pending.

The campaign Pokémon screen updates its selected companion in the URL without a page reload or scroll reset. Verify that changing cards updates the direct link and that refreshing keeps the selected companion. Trainer companion previews open those same direct links.

## Phase UX.5 multiplayer preparation acceptance

Run `node tests/battle-preparation.test.cjs`, `node tests/campaign-adventure.test.cjs`, `node tests/collection-sheet.test.cjs`, `npx tsc --noEmit`, `git diff --check`, all eight Phase 7 runners and `node scripts/test-engine.mjs`. Setup coverage includes deployment validity, ownership, launch gates, terrain and positions, stale snapshots and encounter identity. Local Chrome fixtures exercise the real lobby, map, and dialogs at 1920, 1440, 1024, 768, 390 and 360 px.

Use two independent Discord profiles in a disposable multiplayer campaign. Browser A is owner/GM and participates as a trainer for the first pass. Browser B is an ordinary player.

1. A creates a persistent encounter. B opens the same saved encounter from Headquarters. Compare the encounter reference and refresh both tabs. Confirm both recover the same setup lobby.
2. Open Select Pokémon in both profiles. Choose one active and one reserve. Try exceeding the active limit and check the inline message. Close and reopen, then confirm both selections persisted.
3. Change each team and wait for the other browser to update. Confirm the other trainer is read-only. Ready both, edit one team and verify only that trainer loses readiness.
4. A adds and removes an opponent through the bestiary. Verify B receives both updates and has no enemy or map editing controls.
5. A paints terrain and moves a combatant with both a tile and the coordinate action. Attempt an illegal placement. Close and reopen to confirm that each successful edit saved immediately. There is no unsaved draft to cancel.
6. Try launch with a missing or unready team and without enemies, then meet the existing requirements and start. Both profiles should enter the same active encounter. Compare initiative, ownership and saved terrain. Refresh and recover the same ID.
7. Repeat key checks with a GM-only owner, ordinary player, automated DM and empty roster. Confirm the empty roster links to trainer and team views. If an ineligible registered trainer blocks start, record the explanation and leave recovery for its separate milestone.
8. Repeat selection and readiness at mobile widths. Verify no overflow, launch-bar clearance, long nicknames, sprite fallback, keyboard navigation, Escape and returned focus.

Chrome fixture checks are separate from live Discord, database writes and two-player polling acceptance. The strict raw-data audit findings remain known debt.

### UX.5.1 battlefield editor acceptance

1. In a saved grid encounter, open Configure Battlefield as GM. Select an allied or opposing card and click an empty tile. Confirm the selected token and the saving and success messages. Select an existing token and verify that selection alone sends no edit.
2. Select Paint Terrain and apply a brush on empty tiles. Try painting a wall under a combatant or placing a combatant onto a wall. Confirm an inline rejection and check that the last saved terrain and positions are still shown. Make another valid edit after the rejection.
3. Use Tab to enter the board, arrow keys to move between squares, and Enter or Space to apply the current mode. Expand Advanced Controls and use numeric X/Y inputs and Apply at coordinates. Confirm Export Map is available and Escape restores focus to Configure Battlefield.
4. Check Fit to View and Zoom In at 1920, 1440, 1024, 768, 390 and 360 px. At mobile widths, swipe the tool rail and pan the zoomed map. Verify that the board stays square and zoom scroll stays inside the editor.
5. In a second authenticated browser, verify the ordinary player can see saved map updates and has no editor. Refresh both profiles. With two authorized profiles, attempt conflicting writes and verify that the rejected editor refreshes to the latest saved state. Phase 7E A.2 stays paused.

Run `node tests/battlefield-editor.browser.cjs` with Node 22+ and local Chrome or Chromium. Set `CHROME_PATH` if the browser lives outside the default Windows Chrome install location. The fixture starts a local loopback server and uses installed repository dependencies.

The local headless Chrome fixture exercised all six widths, ordinary-player controls, card and token selection, arrow-key focus, immediate placement and painting, duplicate-click suppression, blocked-placement recovery and advanced coordinates. It used the real editor and combat engine, with a simulated network delay and no live database or Discord session.

### UX.5.2 compact battlefield editor acceptance

Run the Chrome fixture above. It covers six viewport widths at heights of 768, 900 and 1080 px. Pointer interactions use Chrome input events and fixture encounter state.

1. As GM, open Configure Battlefield in a saved grid encounter. At desktop size, confirm the entire board fits between the fixed modal header and footer. Zoom in and scroll the map and sidebar independently, then reset with Fit to View.
2. Drag a sidebar card onto an empty tile and drag its token again. On a touchscreen, use the card grip or token. Confirm the original token stays visible until the save succeeds. Try occupied, blocked, same-tile and outside drops, and cancel a drag with Escape. Confirm no invalid or cancelled drop writes.
3. Try Paint Terrain, click placement and keyboard placement. Check collapsed Advanced Controls, map export, Done and focus restoration. At mobile size, verify tool scrolling away from the grip and select-and-tap placement.
4. With a second authorized profile, save a change during the first GM's drag. Confirm polling cancels the drag and shows the newer board. Test a rejected placement and refresh both profiles. Check that an ordinary player sees confirmed updates without editor access. Phase 7E A.2 remains paused.

## UX.6 immersive combat acceptance

Run `node tests/combat-hud.browser.cjs` using Node 22+ and installed Chrome or Chromium. Set `CHROME_PATH` for a non-default browser location. The fixture mounts the real route and uses the actual combat engine and simulated encounter responses. It exercises representative UI interactions and viewport fit. Authentication, live PostgreSQL persistence, and cross-browser delivery require the checks below.

Use a disposable campaign. Browser A is an authorized GM, also playing a trainer where appropriate. Browser B is an ordinary player.

1. Prepare a saved battle, ready both trainers and start from A. Confirm both profiles show the same encounter, initiative, positions and first turn.
2. Confirm the complete board fits at desktop default zoom. Move by click, keyboard and dragging. Compare remaining movement and positions. Try occupied, blocked, out-of-range, original and outside tiles. Verify B cannot move A's actor.
3. Open Moves, inspect metadata, select a move and confirm no roll occurs before target confirmation. Test cover and range, cancel once and then execute a valid attack. Compare PP, damage and turn resources.
4. Check digital dice, remote replay, and available manual or hybrid input. Compare faces and resolved totals in the log. Exercise a supported saving throw and an opportunity prompt. Record any reaction handoff issue separately.
5. End a turn and advance one complete round. Compare the active card, action, bonus action and reaction indicators across profiles.
6. Inspect from the battlefield and initiative. Switch a healthy reserve on an eligible turn and test a disabled option. Compare position, action cost and resulting team.
7. Open the GM drawer in A. Check authorization, pause, resume and explicit overrides. Verify B lacks the drawer. Use a disposable encounter for termination.
8. Exercise an automated opponent turn and confirm one authoritative transition. Refresh both profiles while active, compare identity, HP, PP, statuses and round, then recover the same battle from headquarters.
9. Repeat movement, targeting, log and End Turn on mobile. Check touch, keyboard focus, Escape, zoom, initiative scrolling and panel layout.
10. Repeat supported actions in sandbox, solo automated mode, a GM-only profile, and a GM participating as a trainer. Keep Phase 7E A.2 paused.

Local UX.6 verification passed TypeScript, Git whitespace, collection, headquarters, battle preparation, the UX.5.2 editor fixture, the eight Phase 7 runners, fourteen engine and normalized-data validators, standalone AI and history assertions, and the active combat fixture. The active fixture passed all 18 combinations of 1920, 1440, 1024, 768, 390 and 360 px widths with 768, 900 and 1080 px heights. It covered fit, touch and mouse interaction, valid and rejected movement, inspection, stale targeting, attack confirmation, remote dice replay, opportunity prompts, initiative overflow, permissions and encounter recovery. Known strict raw-data findings remain tracked separately.

### UX.6.1 combatant visibility and mobile HUD

The combat fixture checked 1920, 1440, 1024, 768, 390 and 360 px at heights of 768, 900 and 1080 px. At 390 and 360 px the mobile action bar measured 85.64 px at all three heights. It covered toolbar containment, non-overlap, accessible action economy labels, mobile movement and targeting, failed placement recovery and ordinary-player restrictions. The no-hover screenshot asserts painted pixel colors for a deterministic mock Pokémon image and trainer avatar. The fixture also checks image fallback, terrain layering and a moved trainer from a newer encounter snapshot. Set `COMBAT_HUD_SCREENSHOT` to an output path before running the fixture to save the idle screenshot.

1. Open a saved active battle in two authenticated profiles. Keep the pointer outside the board. Confirm every visible combatant has artwork or a fallback, an HP bar, and ally or opponent styling.
2. Hover and focus a reachable tile. Confirm the blue treatment leaves the configured terrain visible and that movement cost appears in feedback. Open a move and check the distinct targeting outline. Drag the acting token and confirm the source remains visible until the move resolves.
3. At 390 and 360 px, verify the back button, encounter title, scrollable initiative, Fit, zoom, Map and Roster. Check both rows of the HUD, action indicators, and Log and authorized GM access under More.
4. Change positions and end a turn in the first profile. Verify the second profile sees the new positions and turn without hovering. Repeat at more than one zoom level. UX.6 remains under acceptance review. Phase 7E A.2 stays paused.

## UX.7 battle results acceptance

Run `node tests/battle-results.test.cjs` and `node tests/battle-results.browser.cjs` from the repository root. The Chrome fixture uses the actual page components with mocked archive responses. The unit suite checks the actual handler's GET-only contract, membership gate, campaign predicates, unfinished status and event identity using mocked queries. These checks do not contact a live database. The existing completion runner verifies terminal transaction and history behavior. The independent raw-data audit remains documented debt.

1. Browser A is the GM and Browser B is an ordinary campaign member in a disposable campaign. Complete a victory and open View Results in both browsers. Verify the campaign and encounter IDs, final HP and PP, and recorded command counts.
2. Repeat with defeat and authorized GM termination. Confirm the outcome label and opening the record as an ordinary member. Attempt access with an unauthorized account and with the same encounter ID under another campaign.
3. Inspect a Pokémon and a participating trainer. Compare recorded command attribution and the ordered event/dice details. Check missing historical data and the legacy log excerpt if a suitable legacy record exists.
4. Record campaign and personal HP, PP, XP and rewards before completion, immediately after completion and after repeated results refreshes and journal revisits from both browsers. Current completion records history and does not apply campaign progression. Verify that reads cause no state changes.
5. Search, filter and sort the journal. Open a historical result and return to the same filter and selection. Resume an unfinished encounter separately and return to headquarters without starting a new one.
6. For an existing authorized roster edit, change the current record and revisit the earlier result. Verify its saved final values are stable.
7. Repeat navigation and keyboard inspection on mobile, and finish a sandbox battle. Confirm sandbox results stay local. Repeat representative completion in solo automated mode and GM-only ownership. Keep Phase 7E A.2 paused.

Local verification passed TypeScript, Git whitespace, the UX.7 unit and Chrome fixtures, headquarters, collection, preparation, battlefield editor and active HUD regressions, the standalone history suite, all eight Phase 7 runners, and all fourteen engine/data suites. Results passed six widths from 360 to 1920 px at heights of 768, 900 and 1080 px. The journal passed the same six widths.

### UX.7.1 archive and combat accessibility

Run the existing combat HUD and battle results Chrome fixtures. Set `UX71_SCREENSHOTS` to a directory to save desktop and mobile Pokémon and trainer turns and three same-size results tab screenshots. In authenticated profiles, check identical result widths on refresh and tab changes, portrait scale and opponent card width. Take a Pokémon turn and a trainer turn. Check gold eligible actions, disabled spent or unauthorized actions, target selection before confirmation, and the action strip changing with initiative. On mobile, swipe the strip, inspect move details, and verify End Turn and battlefield fit. Test the existing opportunity prompt separately. Keep Phase 7E A.2 paused.

The UX.7.1 fixtures passed all requested widths and heights. The archive shell measured 1200 px at a 1440 px viewport across all three tabs and reload, and 375 px in the 390 px fixture after the scrollbar. Portrait frames measured 80 px desktop and 48 px mobile. The trainer turn HUD measured 57.19 px desktop and 85.64 px mobile, with separate action strips of 68.38 px and 73.38 px. Trainer checks exercised eligible gold styling, unavailable potions, target confirmation, single execution and the spent-action state.

### UX.7.2 Battle navigation and encounter management

Run `node tests/encounter-management.test.cjs` and `node tests/encounter-management.browser.cjs`. Set `UX72_SCREENSHOTS` to an output directory for headquarters and Battle screenshots at desktop and mobile widths. The browser mounts real headquarters and Battle components with fixture responses. The service test exercises mock query boundaries, exact identities, role denial, campaign scoping, inactive creation, stale versions and one completion. Neither test uses Discord or live database writes.

1. In disposable owner/GM and player profiles, open headquarters with two saved preparations. Follow Battle on desktop and mobile, then verify the campaign, counts, and distinct preparation links.
2. Create from headquarters, verify exactly one new saved ID and its preparation lobby, then return to Battle and create again if allowed. Refresh and use back/forward to confirm they create nothing.
3. Join the original preparations by ID. Start one through the existing readiness workflow and verify Resume Battle opens its ongoing HUD. As an authorized GM, pause and resume it, then confirm ordinary players lack management controls.
4. Dismiss cancellation for a disposable preparation, then confirm cancellation and check the journal entry. Trigger a version conflict from two authorized profiles and verify only the intended current record changes.
5. Complete an encounter and verify results and journal links. Compare campaign and personal records before and after results refreshes. Verify sandbox access remains explicit.
6. Check denied and wrong-campaign access. Repeat representative flows for solo automated DM, human GM and GM-only owners. Check narrow navigation, dialogs and retry behavior. UX.7 remains under acceptance review and Phase 7E A.2 stays paused.

Local UX.7.2 verification passed TypeScript, Git whitespace, encounter management service and Chrome fixtures, headquarters and collection tests, preparation and editor tests, combat HUD and archive fixtures, standalone history, all eight Phase 7 runners, and all 14 engine and normalized-data suites. Headquarters and Battle passed 1920, 1440 and 1024 px at 768, 900 and 1080 px heights, plus 768, 390 and 360 px at 768 px height. Four fixture screenshots were saved. Authenticated multiplayer acceptance remains pending, and the separate strict raw-data audit was not rerun.

### UX.7.3 combat quality of life

Run `node tests/combat-target-memory.test.cjs`, `node tests/battle-preparation.test.cjs`, `node tests/battlefield-editor.browser.cjs`, `node tests/combat-hud.browser.cjs`, `node tests/battle-results.browser.cjs`, and `node tests/encounter-management.browser.cjs`. Set `UX73_SCREENSHOTS` to a directory for results fixture screenshots. The fixtures use local game components and mock persistent responses.

1. As GM, open a disposable preparation with trainers ready and no opponent. Confirm the opponent is the remaining blocker, then add one and verify the ready checklist. Test missing team, unready party, and invalid starting placement. Compare GM shortcuts and ordinary-player waiting explanations.
2. Select a hostile target and confirm an attack. Repeat after another round and verify the target is remembered and the move still needs confirmation. Switch acting combatants and verify independent preferences. Try an allied trainer action and an opportunity prompt, then check the hostile preference.
3. In a second profile, move the remembered target out of range. Verify the selection remains visible and execution is blocked. Faint or remove it and verify it clears. Try unauthorized actions and compare independent saved encounters and sandbox.
4. Complete the battle, open results, switch tabs and filters, expand dice and record details, then scroll. Verify that the scenery scale and position stay fixed and results refresh grants no progression. Repeat on mobile.

Authenticated two-player verification is pending. UX.7 stays under acceptance review. Phase 7E A.2 remains paused. Durable reaction handoff and stale-participant recovery remain separate.

Local UX.7.3 verification passed TypeScript, Git whitespace, targeted preparation, target-memory, archive and encounter-management tests, all eight Phase 7 runners, and all 14 engine and normalized-data suites. The editor, HUD and results fixtures passed the six requested widths at heights of 768, 900 and 1080 px. Browser checks covered a missing opponent as the sole blocker, selection across a round, out-of-range and fainted updates, and stable scenery pixels through tabs, timeline filtering, details and scrolling. The separate strict raw-data audit was not rerun.

### UX.8 GM control center

Run `node tests/gm-center.browser.cjs`, `node tests/encounter-management.test.cjs`, and `node tests/combat-hud.browser.cjs` from the repository root. Set `UX8_SCREENSHOTS` to an existing output directory to capture the GM overview at 1440 and 390 px and bestiary at 360 px. Browser fixtures use application components and mocked responses. The GM fixture passed all six sections at 1920, 1440, 1024, 768, 390 and 360 px, including desktop heights of 768, 900 and 1080 px. It exercised ownership denial, duplicate opponent IDs, versioned edits, read-only inspection, settings lock and override, exact live links, cancellation and role denial. The encounter service fixture passed ownership, role and campaign scoping, stale versions, lifecycle and finalization checks.

Run `npx tsc --noEmit`, `git diff --check`, the eight Phase 7 runners above and `node scripts/test-engine.mjs`. HQ, collection, preparation/editor, HUD, results/history, encounter management, target memory, AI and normalized engine regressions were exercised. The separate strict raw-data audit was not rerun.

#### Authenticated acceptance pending

1. As an authorized owner or GM, open GM Tools from headquarters, visit the six sections and reload a deep link. As an ordinary player, check that navigation remains available and direct GM pages and APIs deny access.
2. Create two disposable preparations. Record their IDs and confirm each Join, Resume and Results link opens the corresponding encounter. Add and remove duplicate opponents in one preparation, then check readiness and the other encounter in a second profile.
3. Compare ownership for GM-created, self-created and other-created encounters. Confirm owned removal is unavailable and active and paused encounters cannot be removed. Dismiss cancellation, verify state is unchanged, then cancel a separate disposable preparation and check both profiles. Archive and history-preservation tests await approved persistence.
4. Inspect party members, including a GM without a trainer, duplicate names and a missing roster. Verify visibility and absence of editing. Verify mode and campaign difficulty as owner, setup inheritance and override, and rejection while active or paused.
5. Open an exact active encounter and verify the live drawer, close and Escape focus, stable map and action strip, supported intervention, reactions, retained target, remote dice and single opponent AI execution in both profiles.
6. Check the six viewport widths across the control center and HUD. Confirm read-only results, retained progression, solo automated and human DM flows, GM participation and sandbox isolation. Record pass, fail or unverified for each check.

### UX.8.1 migration and acceptance

Confirm the target with a connection already configured for the intended database. Use an approved backup or snapshot, confirm the Drizzle 0000–0002 and existing phase SQL prerequisites are present, then apply the new file once. The migration is transactional and requires PostgreSQL DDL access. Run these commands from the repository root in PowerShell with `psql` on PATH and `DATABASE_URL` set locally to the verified target.

```powershell
psql --dbname="$env:DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "SELECT current_database(), to_regclass('campaign_encounters'), to_regclass('campaign_encounter_events'), to_regclass('campaign_encounter_history');"
psql --dbname="$env:DATABASE_URL" -X -v ON_ERROR_STOP=1 -f migrations/ux-8.1-encounter-archive.sql
psql --dbname="$env:DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name='campaign_encounters' AND column_name IN ('archived_at','archived_by'); SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='campaign_encounters'::regclass AND conname IN ('campaign_encounters_archive_lifecycle_check','campaign_encounters_archived_by_fkey'); SELECT indexdef FROM pg_indexes WHERE schemaname='public' AND indexname='campaign_encounters_unarchived_updated_idx';"
```

If the application must roll back, deploy the pre-archive code and retain the additive schema and database backup. Old code may expose archived encounters in operational lists. Before serving old code, arrange maintenance and decide whether records should be restored to operational lists. Dropping the columns removes archive timestamps and actors permanently and makes archived rows operationally visible. Export the metadata first if an independently approved schema rollback is necessary.

Run `node tests/encounter-archive-migration.cjs` with Docker and a local PostgreSQL 17 Alpine image for isolated migration validation. It creates and removes its own container with networking disabled. It verifies the baseline migration chain, historical row equality, nullable defaults, actor deletion, lifecycle constraint and operational index. Run `node tests/encounter-management.test.cjs`, `node tests/gm-center.browser.cjs`, and `node tests/combat-hud.browser.cjs` for API, service and Chrome fixture checks. `UX8_SCREENSHOTS` points to an existing desktop/mobile screenshot output folder. Regression coverage also includes headquarters, collection, preparation/editor, results/history, target retention, AI, eight Phase 7 runners and fourteen engine/data suites. The strict raw-data audit is tracked separately and was not rerun.

#### Two-profile verification pending

1. Open GM Tools and Battle management with the creator and a second authorized GM. Verify only the creator can archive and restore. Use a third ordinary player session where available to verify archive page and API denial.
2. With a disposable preparation open in both profiles, dismiss the archive confirmation and verify no change. Confirm Remove encounter and check that HQ, Battle and bestiary drop the ID and the second profile shows the archived notice. If the second profile sends a stale readiness, edit or start command, verify rejection.
3. Restore the same preparation. Verify its ID, teams, terrain, positions and readiness, then exercise the normal start gates. Verify active and paused encounters show a specific blocked reason.
4. Archive and restore a cancelled preparation. Complete another disposable encounter, record its exact result URL, snapshot, event list, journal entry and rewards. Archive and restore it, and compare all saved data and roster HP, PP and XP with the originals.
5. Verify keyboard focus, Escape, error and pending states, counts, empty archive and mobile layout. Record results for two real Discord profiles.

### UX.9 verification and handoff

The baseline was 4cd83b3. The signed-out server was http://localhost:3000. The root and invite entry returned 200. GM, direct saved Battle and Trainers returned 307. Encounter collection, archived collection, encounter detail, GM party and history APIs returned 401. The configured development database had both archive columns. These checks used no signed-in accounts or live campaign mutations.

From the repository root in PowerShell, use these commands. The standalone AI and history commands above compile their own engine modules into a temporary directory.

```powershell
npx tsc --noEmit
git diff --check
foreach ($suite in @('campaign-adventure','collection-sheet','battle-preparation','battle-results','encounter-management','combat-target-memory')) { node "tests/$suite.test.cjs" }
node tests/encounter-archive-migration.cjs
foreach ($runner in Get-ChildItem scripts/test-phase-7*.cjs) { node $runner.FullName }
node scripts/test-engine.mjs
foreach ($suite in @('combat-hud','battlefield-editor','battle-results','encounter-management','gm-center')) { node "tests/$suite.browser.cjs" }
node scripts/audit-game-data.mjs public/data --strict
```

Gate 1 checked TypeScript, whitespace, UX and isolated archive suites and the expanded browser matrix. The baseline compact editor and HUD failed at 844x390. The verified fixes preserve square tiles and independent zoom scrolling. At short landscape sizes the permanent move list sits beside the map. A browser assertion checks that the roster control stays clear of that list. Gate 2 added Chrome accessibility-tree, keyboard, Escape, focus recovery, reduced motion and reconnect assertions. The eight Phase 7 runners and 14 engine and normalized-data suites exited 0. Gate 3 reran the local gates and added real signed-out HTTP checks. The strict audit returned exit 1 with the same baseline count of 36 findings. Canonical data was left unchanged.

The shared browser matrix includes 1920, 1440 and 1024 px widths at 768, 900 and 1080 px heights, 768x768, 768x1024, 390x768, 390x844, 360x768, 360x800, 844x390, 960x540 and 640x480. Fixtures use real UI components with seeded responses. Set UX9_SCREENSHOTS to an existing directory for three compact HUD screenshots. UX72_SCREENSHOTS and UX8_SCREENSHOTS capture headquarters/Battle and GM screens. Compact Embedded viewport checks are exploratory.

#### Performance sample

In Chrome at 1440x900, an active saved-battle fixture delayed each polling response by 1600 ms. Over a 5600 ms window, requests started fell from six to three, and peak concurrency fell from two to one. The optimized fixture verified an unmount abort and no subsequent timer requests. Reproduce with `$env:UX9_POLL_PROFILE='assert'; node tests/combat-hud.browser.cjs`, then remove the variable before normal fixture runs. This was a synthetic latency measurement. Live latency, React render counts and sprite download timings are not measured comparisons.

#### Authenticated acceptance checklist

1. In a disposable solo automated campaign, create or import a trainer where supported, inspect the party, prepare a battle and start. Complete the battle, open the result and journal, then create a second encounter and verify its unique identity.
2. In a disposable human GM campaign, use two independent Discord profiles. Join the exact saved preparation, select independent active and reserve teams, verify shared readiness, configure opponents and terrain, and start. Exercise permitted moves, switching, reactions and remote dice. Verify both profiles see the same result and can return to HQ.
3. Test assisted DM mode where supported. Verify campaign difficulty and an explicit setup override, existing AI scheduling and role-appropriate intervention.
4. As creator, archive a preparation while the other profile has it open, restore it and verify the same ID, readiness, map and teams. Archive and restore a completed encounter, checking journal, direct result, snapshot, events and roster HP, PP, XP and rewards. Verify denial for other creators, ordinary players, wrong campaign and active or paused encounters.
5. Repeat representative paths with keyboard only, at portrait and landscape sizes. Check empty states, failed network requests, reloaded selections, stale participant behavior and reaction handoff. Keep the Phase 7E A.2 stale participant and reaction handoff findings separate. No live Discord sessions or disposable authenticated campaign accounts were available for this run.

## RF.1 baseline stabilization

Baseline d85ca9311fdbc05f3d0a45ead57f941273945ec8. The two new regression cases failed on the baseline with exit 1. `$env:RF1_PREPARATION_ONLY='1'` followed by `node tests/combat-hud.browser.cjs` found the sandbox builder in saved solo setup. `node tests/saved-battle-entry.test.cjs` found that paused-campaign SSR dropped the requested encounter. They exercise the real component and SSR handler with stubbed external dependencies.

| Command | RF.1 result |
| --- | --- |
| `npx --no-install tsc --noEmit --incremental false` | Exit 0. |
| `node scripts/test-engine.mjs` | Exit 0, 14/14 suites, including 34 environment scenarios. Five known unresolved TM references and two unavailable moves. |
| `node scripts/test-phase-7a.cjs`, `node scripts/test-phase-7b.cjs`, `node scripts/test-phase-7b-completion.cjs`, `node scripts/test-phase-7c2.cjs`, `node scripts/test-phase-7d.cjs`, `node scripts/test-phase-7e-a.cjs`, `node scripts/test-phase-7e-a1.cjs`, `node scripts/test-phase-7e-a2.cjs` | Each exit 0, with 21, 18, 14, 13, 6, 16, 10 and 8 assertions respectively (106 total). |
| `node tests/campaign-adventure.test.cjs`, `node tests/battle-preparation.test.cjs`, `node tests/encounter-management.test.cjs`, `node tests/battle-results.test.cjs`, `node tests/collection-sheet.test.cjs`, `node tests/combat-target-memory.test.cjs` | Six exits 0. Encounter management verifies null-lobby multiplayer reads and rejects both combat and lifecycle writes without mutating the row. |
| `node tests/saved-battle-entry.test.cjs` | Exit 0. Real SSR handler with session/repository stubs. Covers authorized active, paused and completed saved entry, invalid and absent IDs, sandbox intent, legacy creation redirect, and access denial. |
| `node tests/encounter-management.browser.cjs`, `node tests/battlefield-editor.browser.cjs`, `node tests/combat-hud.browser.cjs` | Three exits 0. Existing viewport, interaction and history fixtures plus the added RF.1 flow. |
| `node scripts/audit-game-data.mjs public/data --strict` | Exit 1 with the same 36 baseline issues. No raw data changes. |
| `git diff --check` | Exit 0. |

The RF.1 browser flow loads the real CreateEncounter and battle components, with router navigation and API fixtures. It follows mocked POST 201 to the returned UUID URL, GET, persisted preparation and server command simulation through the real engine. It covers solo roster and empty team, stale revision and duplicate start clicks, lost start response, multiplayer readiness and start, refresh, Back/Forward, bare recovery, null multiplayer lobby, inactive campaign view, malformed snapshot, failures with 401/403/404/500, archived snapshots, and zero encounter API calls from explicit sandbox. Browser fixtures do not run a real Discord session or database.

### Authenticated acceptance checklist

The project owner reported RF.1 and RF.1.1 manual acceptance passed at RF.2 preflight. The checklist below records the scenarios for repeat testing. The stabilization fixtures and rollback-only RF.1.1 integration did not verify a full Discord OAuth journey or migration lineage. Use isolated test credentials and disposable campaigns.

- Create a solo encounter from both headquarters and the Battle list. Check POST 201, the exact UUID in the URL and the matching detail GET. Select roster Pokémon, add opponents, edit valid placement, and start. Refresh and use Back/Forward. Attempt a stale start from another tab and confirm no duplicate event.
- Pause the campaign and reopen the saved battle by its exact link. Verify read-only display and preserved battle status. Check a completed campaign's saved link and results, an archived encounter, a legacy history entry, and unauthorized/direct URL access.
- In two authenticated multiplayer profiles, join a disposable campaign, open the same encounter, select only owned Pokémon, ready each eligible trainer and confirm only an authorized manager can launch. On a disposable legacy null-lobby fixture, verify reads remain available and combat/lifecycle writes fail closed.
- With a recent saved encounter, visit the bare battle URL and then explicit sandbox. Verify deliberate recovery from the former and independent local play from the latter. Compare saved version, events and results afterwards.
- Once separately approved, verify the applied Drizzle and phase migration lineage on a disposable database. Record any real incident play mode, exact URL shape and response status. A newly created multiplayer incident remains unverified.

## RF.1.1 invitations and development sign-in

### Setup and manual acceptance

1. Use the local development database with the existing `dev-test-trainer-001` user and the expected campaign and encounter migrations. If the user is absent, the login reports it and leaves the database alone.
2. Add `ENABLE_DEV_LOGIN=true` to the server's local environment and start the app with `npm run dev`. Keep `NEXTAUTH_URL` on a loopback origin, such as `http://localhost:3000`. Use the exact configured hostname and port in the browser.
3. As the owner in one profile, open a disposable multiplayer campaign. On headquarters, select **Invite Players** beside **View Party**. Set the expiry and use limit, generate a link, and copy it. Check that **GM Tools → DM settings → Campaign administration and invitations** still opens the same invitation controls.
4. In another profile, visit `/dev-login` on the same configured origin and click **Sign in as Test Trainer**. Open the copied invitation and click **Join Adventure**. Confirm headquarters shows the new player and the original owner profile remains signed in separately.
5. Prepare an encounter and register each player's campaign Pokémon. Verify each account can register its own roster and an attempt to register the other player's Pokémon is denied. With expired or revoked links, verify redemption is denied. With the flag unset, verify both development login routes return 404.

The page and API require `NODE_ENV=development`, an exact `ENABLE_DEV_LOGIN=true` flag and a matching loopback origin. Keep the flag server-side. The POST requires a same-origin request and creates a database session expiring in one hour. The cookie uses HttpOnly and SameSite=Lax, plus Secure over HTTPS. Use the local Discord flow for normal accounts.

### Recorded verification

| Check | Result |
| --- | --- |
| `npx --no-install tsc --noEmit --incremental false` and `git diff --check` | Both exit 0. |
| `node tests/encounter-management.browser.cjs` | Exit 0. Browser fixture covered owner, GM, authorized player and unauthorized player, inactive and late-join-closed policy messages, copy confirmation and revocation. The clipboard and API responses are fixture doubles. |
| `node tests/gm-center.browser.cjs` | Exit 0. Six GM route sections across nine viewport widths and lifecycle, role and focus regressions passed. |
| `node tests/encounter-management.test.cjs`, `node tests/saved-battle-entry.test.cjs`, and `node tests/battle-preparation.test.cjs` | Each exit 0. |
| `node scripts/test-phase-7e-a.cjs` and `node scripts/test-phase-7e-a2.cjs` | Each exit 0, 16 and 8 assertions respectively. |
| `$env:RF11_VERIFY_LOCAL_DB='true'` then `node --env-file=.env.local tests/invitation-dev-login.integration.cjs` | Exit 0. Two isolated Chrome profiles used real database-backed NextAuth sessions against a loopback HTTP test harness running the app handlers. The Test Trainer used the actual development sign-in form. The owner used a fixture-created session. Verified production 404, flag-off 404, origin rejection, invitation issue/list/redeem/use count, expiry and revocation rejection, and both profiles registering different owned roster Pokémon in the same persistent encounter. A cross-owner attempt returned 403. |

The authenticated integration checks use the local PostgreSQL database inside a single rollback-only transaction. They check the Test Trainer row and the encounter columns they need before writing fixtures. They do not require Discord credentials or apply migrations. The full Next.js and Discord OAuth journey remains a separate manual check. The startedAt writer and complete late-join enforcement remain in the lifecycle backlog (B05).

## RF.2 Checkpoint B verification

Run `node tests/rf2a-legacy-compatibility.test.cjs` and `node tests/rf2b-v2-combat.test.cjs` for the engine comparisons and v2 scheduler regressions. The latter optionally accepts `RF2B_VERIFY_DISPOSABLE_DB=true` and `RF2B_DATABASE_URL` for an empty loopback PostgreSQL database named `rf2b` provisioned with the existing migration lineage. The fixture executes within a rollback-only transaction. See [exact suite results and database evidence](implementation/RF2B-Versioned-Combat-Checkpoint.md#verification-and-migration-evidence). [Authenticated v2 route and presentation evidence](implementation/RF2C-Integrated-Combat-Checkpoint.md) is recorded separately.

## RF.2 Checkpoint C verification

Use the existing three journal SQL files and six phase SQL files in Checkpoint A order to provision an empty disposable loopback PostgreSQL database named `rf2c`. Seed only the existing development Test Trainer identity (`dev-test-trainer-001`). Set a process-local `DATABASE_URL` and `NEXTAUTH_SECRET` for this database, then run `node tests/rf2c-v2-lifecycle.integration.cjs` with `RF2C_VERIFY_DISPOSABLE_DB=true`. The integration harness commits test rows to the disposable database to exercise genuine concurrent transactions and leave data available for restore comparison. It checks for an empty campaign/session baseline before testing.

For the application walkthrough, use **Create New Encounter → Create encounter** from Headquarters, Battle encounters or GM Center. The ordinary POST and saved GET should contain `state.modelVersion: 2`. Use an existing v1 record or a seeded legacy fixture for the v1 control. Use a separate profile for Test Trainer under the RF.1.1 development setup above. [Exact results and manual checklist](implementation/RF2C-Integrated-Combat-Checkpoint.md)

## RF.3 Checkpoint A verification

The baseline tests cover the inspected RF.2C working tree. The first concurrent Combat HUD fixture run failed and the isolated rerun passed. The raw-data audit reproduced the 36 baseline findings. The finalized RF.2 baseline subsequently passed ordinary solo and multiplayer v2 creation and mixed-model restore on disposable PostgreSQL. RF.3 authenticated lifecycle and migration verification await the approved implementation. [Commands and checklist](implementation/RF3A-Campaign-Lifecycle-Checkpoint.md#baseline-verification)

## RF.3 Checkpoint B verification

Run the nonmutating engine, phase, focused and browser commands in the [Checkpoint B results](implementation/RF3B-Campaign-Adventure-Checkpoint.md#verification). The adventure browser fixture extends headquarters coverage with the five destinations, the server-resolved primary action, map travel, refresh recovery and Studio denial. Export fixture screenshots by setting `UX72_SCREENSHOTS` to an existing folder when running `node tests/encounter-management.browser.cjs`.

Use `node tests/rf3b-adventure-migration.cjs` with local Docker and the cached `postgres:17-alpine` image. The runner uses a network-isolated container and tests clean install, RF.2 upgrade, rollback before commit, foreign-key scope, retention and custom-format restore. For the authenticated suite, use an empty disposable PostgreSQL database named `rf3b` bound to `127.0.0.1`. Apply the three existing journal SQL files and six phase SQL files in the recorded order, followed by `migrations/rf3-adventure-foundation.sql`. Seed only the Test Trainer identity and run `node tests/rf3b-adventure.integration.cjs` with process-local `DATABASE_URL`, `NEXTAUTH_SECRET` and `RF3B_VERIFY_DISPOSABLE_DB=true`. The test commits disposable rows to exercise transaction races. The real NextAuth sessions and route handlers run through a local HTTP harness. The guest signs in through the real development form, and the test adapter creates the owner's fixture session.

The normal development migration was applied separately to the verified local Docker PostgreSQL after disposable checks passed. Its backup is in the container's persistent PostgreSQL volume. Follow the [manual checklist](implementation/RF3B-Campaign-Adventure-Checkpoint.md#acceptance-checklist) for application review and full Discord OAuth.

### RF.3B.1 verification

After the RF.3 foundation SQL, apply `migrations/rf3b1-trainer-skill-profile.sql` to the disposable `rf3b` database before starting the authenticated runner. The migration test exercises the nullable profile column on clean and upgrade databases and checks rollback and restore. The authenticated runner mounts the actual Adventure components in its fixture shell and uses genuine database-backed sessions and the application API handlers. See the [RF.3B.1 walkthrough](implementation/RF3B-Campaign-Adventure-Checkpoint.md#updated-bellwater-acceptance-checklist).

### Checkpoint B owner acceptance

The owner completed Checkpoint B manual acceptance, including RF.3B.1 and the final skill-panel follow-up. The acceptance applies to the reviewed adventure and lifecycle workflows. Full Discord OAuth remains a separate verification item.

### RF.3 Checkpoint C

Run `node tests/rf3c-adventure.integration.cjs` under the same disposable `rf3b` and `RF3B_VERIFY_DISPOSABLE_DB=true` setup described above, with the accepted RF.3B migration chain. It exercises the same real route handlers and NextAuth test sessions through the loopback harness. The generation stage and authenticated solo and multiplayer stages cover the new persistence contract. Keep each suite on a fresh disposable database. Closeout covers defeat, simultaneous-faint draw, live termination, saved results, refresh, revisiting the originating scene and exactly-once settlement. The draw seeds HP and Aftermath in disposable preparation and resolves through the actual combat API.

### RF.4B database acceptance

Run `RF4B_ACCEPTANCE_DISPOSABLE=true node tests/run-rf4b-acceptance.cjs --run` only when local Docker is available and the cached `postgres:17-alpine` image exists. The runner creates a uniquely named container for each suite, publishes PostgreSQL only on an OS-assigned `127.0.0.1` port, provisions the recorded journal/phase/RF.3/RF.4 migration chain, and seeds only the Test Trainer identity. Each authenticated suite requires `RF4B_VERIFY_DISPOSABLE_DB=true`, the exact loopback target `127.0.0.1/<rf4b>`, and an empty campaigns/sessions baseline. XP, capture inventory, and ownership/progression run against separate fresh databases. The runner stops only its own generated containers in `finally`; it never drops databases or touches an externally configured database. Docker provisioning failure is an environment blocker; do not point these committing suites at a shared or player database.

Run `node tests/combat-hud.browser.cjs` for fixture-based contrast of model 1 and model 2 campaign Pokémon pickers and keyboard access to individual dice replay and the overflowing results summary. Run `node tests/battle-results.browser.cjs` for saved outcomes and read-only refresh. The owner demonstrated the integrated loop and confirmed all RF.3 manual acceptance tests passed, including the closeout. Full Discord OAuth remains open. [Commands, results and manual steps](implementation/RF3C-Integrated-Adventure-Checkpoint.md)

## Internal move testing sandbox (assistant/developer use)

The local command-line combat lab is intended for automated development, not player acceptance. It creates synthetic V2 encounters in memory, using the same engine and serialized command path as live combat. No web server, database, campaign, credentials or deployment is involved. Synthetic move assignments deliberately bypass normal species learnsets so isolated mechanics can be exercised; they do not alter the game catalog.

Commands (repository root):

- `node tests/move-sandbox.test.cjs` ? sandbox self-tests.
- `node scripts/move-sandbox.cjs --move brine 5 hit` ? one move, selected level and dice policy.
- `node scripts/move-sandbox.cjs --smoke 1,5,10,17` ? all supported non-Struggle handlers at the four level bands.
- `node scripts/move-sandbox.cjs --stdin` ? JSON scenario or array (up to 500 scenarios), supplied by the development agent.
- `node scripts/move-sandbox.cjs --file path/to/scenario.json` ? repeat a local scenario.

The module exports create, command, summary, run and batch. Fixture fields: a/b (species, level, maxHP, hp, ac, tempHP, scores, speed, position, moves, ability, volatile, nonvolatile, modifiers), seed, terrain, rules and initiative. Each step accepts an actual V2 command, explicit faces or a bounded dice policy (strict, seeded, min, max, mid, hit, miss), optional expected error and dotted-path assertions against the resulting record. The 'hit'/'miss' policies bias attack-roll prompts only; they are not guarantees of a successful/failed attack under all rules. All successful commands assert immutable input, one revision increment and exact serialized replay. Pending/failed commands assert no input mutation. Errors are reported individually in batch mode. For authoritative rule acceptance, supply explicit independent expectations from the handbook rather than treating smoke success as correctness. Use this lab first when implementing a move, then run the focused coverage tests and relevant integration/regression tests. Multi-target geometry beyond two Pok?mon, browser interaction and DB persistence still require their dedicated suites.

Initial verification: sandbox self-tests passed; 207 non-Struggle executable handlers x levels 1, 5, 10 and 17 = 828 smoke executions with zero failures. Coverage remains 208/673; this checkpoint adds tooling, not move handlers. No production or save changes.

### Consolidated move automation regression

Run `node scripts/test-move-automation.cjs` from the repository root for compiler consistency, all discovered `tests/move-*.test.cjs` suites and the four-level in-memory smoke sweep. This runner does not touch databases or production; the move audit, TypeScript, engine/V2 and authenticated integration gates remain separate. New family tests matching the filename pattern are picked up automatically.

### Multi-combatant internal sandbox

The internal move-sandbox scenario accepts optional `extra: [{id,side,spec}]` fixtures in addition to `a` and `b`. Supply distinct positions and initiative faces for the extra combatants. The area-family suite covers friendly fire, independent saves, shared damage rolls, exact margins, radius and walls, cures, multi-faint and replay; it runs through the consolidated move regression runner.
