# RF.3 Checkpoint C · Integrated adventures

Checkpoint C is owner-accepted and finalized on `feat/rf3-campaign-adventure-foundation`. It builds on accepted Checkpoint B (`f33a2884328b4b95a80912fe49f62b66c8be4ddb`) and RF.2 (`a6b2fe9`). [Accepted Checkpoint B](RF3B-Campaign-Adventure-Checkpoint.md)

## RF.3F encounter generation

- Published scenes can carry typed story, random and wild encounter opportunities. A human or assisted GM can create a custom opportunity in the current scene from GM Studio. Pools accept canonical species IDs that the existing combat factory can register with supported moves. Publication and ad hoc creation reject empty, invalid and unsupported pools.
- The conservative setup defaults are one opponent, a clearing and the campaign’s difficulty. A manager-authored template can select one to three opponents, use a bounded pool of up to sixteen distinct species, choose a clearing or trail and specify an encounter difficulty override. Random checks are opt-in per scene and occur on committed arrivals, using the private run seed and visit ordinal. A successful opportunity is spent for that run and scene. Human GMs can adjust the generated preparation through the existing authorized controls. [Authoring and generation](../../src/engine/core/adventure-encounter.ts) · [Factory](../../src/services/persistent-encounters.ts)
- Discovery records a blocking link at the current visit. It pins the trigger, authored choice, template and seed in the adventure event. A separate **Prepare encounter** action creates and attaches one model 2 battle under the same campaign lock. It uses existing opponent registration, placement and snapshot validation. Standalone creation continues to use the same factory. [Encounter transitions](../../src/services/adventure-encounters.ts)
- Active membership, role, campaign phase, exact visit and encounter policy are checked per command. Wild opportunities use the campaign’s existing player encounter setting. The campaign lock, adventure revision, command receipt and scoped link constraints protect discovery, preparation and result application from replay and races. GET projects state and creates no records. [Adventure commands](../../src/services/adventure-play.ts) · [Read projection](../../src/services/adventure-read.ts)

## RF.3G unified loop

`Adventure → discovery → saved preparation → readiness (multiplayer) → battle → results → original scene`.

Continue Adventure resolves the current link before considering ordinary saved battles. Setup opens the exact encounter. Multiplayer readiness stays with the existing roster and lobby rules, including ownership checks and manager-authorized launch. Automated linked preparation exposes active and reserve selection, a read-only prepared map and **Begin Battle**. A campaign pause keeps the saved encounter viewable and blocks writes until resume. [World UI](../../src/components/campaign/AdventureScreen.tsx) · [Preparation](../../src/components/campaign/V2Preparation.tsx)

The results page offers **Continue Adventure** on linked battles. **Return to scene** checks the exact completed v2 snapshot revision and moves the link to settled in the same transaction as any authored victory objective and the journal entry. The originating visit is already the authoritative cursor and stays current throughout this loop. Defeat, draw, cancellation and termination return to that scene with a recorded outcome. The existing combat engine represents an ended fight as termination, including a retreat handled through the existing ending control. A preparation archived before launch can be released by a manager while retaining the archived battle record. Historical results stay readable and returning to Adventure after an already settled battle follows the current saved cursor. [Results](../../src/components/campaign/BattleResults.tsx) · [Settlement](../../src/services/adventure-encounters.ts)

## RF.3H demonstration and persistence

**The Bellwater Tower Encounter** is a separate template. It reuses the connected marsh locations and the authored Investigation check from The Lamps of Bellwater, and adds a configured encounter at Lantern Tower. Victory completes **Clear the tower entrance**. This optional goal keeps the lamp story playable after defeat or cancellation. The existing Bellwater definition and historical runs remain valid. [Templates](../../src/engine/core/adventure.ts)

The existing `adventure_scenes.choices` JSONB stores the new authored entry shape. The existing adventure link table stores the scoped run, visit, encounter and transition status. Adventure events store trigger and result evidence, and the existing encounter `created` event supplies origin information to the battle and result UI. This uses the accepted Checkpoint B schema and migration chain. The Drizzle adventure schema edit is the TypeScript type for the existing JSONB column. Normal development data was left on the accepted schema. [Typed storage](../../src/db/schema/adventures.ts)

## Owner walkthrough and closeout

The owner demonstrated solo and multiplayer adventure-to-battle play, trainer skill checks, GM rulings, objective progression, synchronized readiness, individual Pokémon initiative, shared dice results, battle completion and return to Adventure. The owner confirmed all RF.3 manual acceptance tests passed, approved the closeout, and authorized its local checkpoint commit.

- The campaign Pokémon picker now uses a dark navy control and options with light text and a gold keyboard focus outline. The same style applies to model 1 solo preparation and model 2 solo and multiplayer preparation. [Styles](../../src/styles/battle-preparation.css)
- The shared dice dialog keeps its actions below the scrollable roll details. **Continue / skip** stays in the viewport during individual replay and the final summary. Existing dice settings, submissions and replay rules still apply. [Battle page](../../src/pages/campaigns/%5Bid%5D/battle.tsx) · [Styles](../../src/styles/combat-immersive.css)
- Custom definitions in GM Studio can set `template.aftermath` on an encounter choice, with optional `victory`, `defeat`, `draw`, `cancelled` and `terminated` descriptions. The validated text for the resolved outcome replaces the original scene description after **Return to scene**. Keep facts players still need, such as the lamp and wick, in the replacement. Outcome summaries remain separate in the journal, and only the existing victory contract can complete its optional objective. Settlement pins the text in the event for that run and scene. Subsequent refreshes and return visits reuse it. Definitions and settled events without authored aftermath keep their existing scene description. Publish a fresh Bellwater Tower definition to walk through the updated text. [Authoring contract](../../src/engine/core/adventure-encounter.ts) · [Scene projection](../../src/services/adventure-read.ts)

## Campaign save/restore and party validation follow-up (2026-12-05)

This worker pass inspected the saved implementation and existing reports before verification. The current code keeps the adventure cursor and objective state in the run/visit/progress records, resolves **Continue Adventure** against the exact active visit and linked encounter, and projects the current scene and objective statuses without writing. The current admission contract serializes invite issuance/redemption, role/player-seat changes and gameplay start against the campaign lock. A started campaign rejects new player seats when late joining is disabled; an active existing member remains eligible to reconnect. When late joining is explicitly enabled, eligible invitation redemption and member restoration remain available.

Focused checks passed: `node tests/campaign-adventure.test.cjs`, `node tests/adventure-quest.test.cjs`, `node tests/world-adventure-bridge.test.cjs`, `node tests/multiplayer-lobby-ui.test.cjs`, `npx tsc --noEmit`, and `git diff --check`. These validate Continue navigation decisions, objective gates and persisted-view contracts, world/encounter link handling, lobby selection/readiness UI state, compilation and whitespace. No reproducible source defect was found in this read-only pass, so no application code changed.

The authenticated isolated-campaign browser/API suite was not completed in this environment. `node tests/adventure-lobby.integration.cjs` stopped at the harness's explicit opt-in guard: `RF3B_VERIFY_DISPOSABLE_DB=true` and a prepared disposable PostgreSQL database are required. No database URL/fixture was provided or provisioned, so campaign mutations and browser acceptance were not attempted. This is an environment blocker, not a passing integration result.

Manual browser acceptance remains **pending** for this assignment. On a fresh disposable sample campaign with two independent authenticated profiles:

1. Begin the Bellwater adventure, complete an optional objective, travel to a second scene, refresh both profiles, and verify the current location, visit and objective status restore identically. Use Continue Adventure and verify it opens the same scene without changing the saved revision or journal.
2. Submit a scene action, refresh before adjudication, resolve it once, then replay the same command ID. Verify the action/outcome and journal entry appear once; confirm stale revision is rejected without moving the cursor.
3. Confirm each player's active and reserve Pokémon selections survive refresh/reconnect, only the owning player can change their selection, and the manager sees the same party roster. Start a linked battle, reconnect, and verify the same encounter ID, active roster and phase are restored.
4. With late joining disabled, start the campaign and verify a new invitation redemption, rejoining/restoring a departed player, and promotion to a player seat are rejected; verify an already-active member can reconnect and that rejected admissions do not consume invitation uses. Enable late joining and verify a newly eligible invitation redemption/restoration succeeds.
5. Repeat a refresh/reconnect after scene progress and after returning from battle results. Confirm campaign party/progress changes remain campaign-scoped and do not alter personal trainer or Pokémon records.

Once an isolated PostgreSQL target is available, run `RF3B_VERIFY_DISPOSABLE_DB=true node tests/rf3b-adventure.integration.cjs` and `node tests/rf3c-adventure.integration.cjs` as documented in [Testing](../../TESTING.md), then perform the browser checklist above. Do not substitute a normal or production database.

## Manual acceptance

### Closeout spot checks

1. In linked preparation, open the campaign Pokémon picker at desktop width and on a phone. Check the selected value, option list and keyboard focus.
2. In a short or landscape viewport, trigger several shared dice rolls with **Auto-dismiss overlays** turned off in Battle settings. Advance the rolls, scroll the final details and dismiss the summary by keyboard or touch.
3. Use a freshly published Bellwater Tower definition. Compare the tower description before the fight, on returning from results and after refresh. Confirm the new description agrees with the battle and still provides the lamp context. If you repeat a terminal path, confirm defeat, draw and live termination leave **Clear the tower entrance** open and produce one journal entry.

### Automated solo

1. Create a disposable solo automated campaign that has a campaign trainer with battle-ready Pokémon. Use the existing trainer import and roster workflow.
2. Open **GM Studio**, leave **Structured** selected, and choose **Publish The Bellwater Tower Encounter**. Open **Adventure**, select that adventure, then **Begin Adventure**.
3. Ask the ferrymaster about the lamp at Reed Landing. Select Glass Causeway on the world map and travel. Roll **Survey the markers**. Read the optional clue or authored failure and confirm refresh preserves the roll.
4. Travel to Lantern Tower and choose **Investigate the tower entrance**. Refresh. Verify the same discovery remains and select **Prepare encounter**, then **Open preparation**. On mobile, confirm that the solo screen shows the configured opponent and allows active and reserve selection.
5. Add an owned Pokémon as active and optionally add a reserve. Select **Begin Battle** and complete the Pokémon-only fight. Open **View results**, choose **Continue Adventure**, then **Return to scene**. On victory, confirm **Clear the tower entrance** is complete and the journal contains one settlement. Refresh and verify the party is still at Lantern Tower.
6. Light the signal lamp and signal that the crossing is open. Verify the completion summary and journal. For a cancellation pass, use a fresh run and end preparation before launch. Return to Lantern Tower and verify the optional battle objective stays open.

### Authenticated multiplayer

1. Create a disposable human or assisted campaign. Admit the second player using an invitation in an independent browser before Begin Adventure, and set up a campaign trainer and roster for each account.
2. Publish and begin the same demonstration. Share travel across Reed Landing, Glass Causeway and Lantern Tower. Have the second player request Survey and the GM adjudicate. Open the tower discovery in both clients and confirm that preparation resolves to one encounter ID.
3. Add owned active and reserve Pokémon on each client. Ready each participant under the existing rules. Confirm that an ordinary player cannot launch or select the other player's Pokémon. Launch as the manager. Refresh or reconnect from the second profile and verify the same initiative and encounter.
4. Pause the campaign in GM Studio. Confirm the battle opens read-only and Continue Adventure shows pause recovery. Resume, complete the fight and inspect Results in both profiles.
5. Use **Continue Adventure → Return to scene**. Confirm both clients synchronize to Lantern Tower, one result event and the same objective state. Complete the lamp scene and check the journal.

## Changed files

- Domain and data typing `src/engine/core/adventure.ts`, `src/engine/core/adventure-encounter.ts`, `src/db/schema/adventures.ts`.
- Services `src/services/adventure-authoring.ts`, `src/services/adventure-encounters.ts`, `src/services/adventure-play.ts`, `src/services/adventure-read.ts`, `src/services/game-data.ts`, `src/services/persistent-encounters.ts`, `src/services/persistent-combat.ts`.
- API, page and contracts `src/pages/api/campaigns/[id]/history.ts`, `src/pages/campaigns/[id]/battle.tsx`, `src/lib/adventure-input.ts`, `src/lib/adventure-view.ts`, `src/lib/battle-results.ts`, `src/lib/saved-battle.ts`.
- Interface `src/components/campaign/AdventureScreen.tsx`, `AdventureStudio.tsx`, `AdventureWorld.tsx`, `BattleResults.tsx`, `V2Preparation.tsx` in the same directory.
- Verification `tests/rf3c-adventure.integration.cjs`, `tests/combat-hud.browser.cjs`.
- Documentation `docs/PROJECT_STATE.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/GAME_RULES.md`, `docs/CHANGELOG.md`, `docs/ROADMAP.md`, `docs/TESTING.md`, `docs/v2-audit/REQUIREMENTS_TRACEABILITY.md` and this report.

## Verification

| Check | Result |
| --- | --- |
| C1 `node tests/rf3c-adventure.integration.cjs` generation stage | 50 authenticated HTTP assertions passed before navigation work. The initial preparation hit a catalogued species with no supported moves. Publication now rejects that pool through existing combat registration validation. The retry passed for authored, random, wild and GM creation, allowed and invalid pools, deterministic generation, difficulty, legal positions, model 2, standalone creation and races. |
| C2 and H `node tests/rf3c-adventure.integration.cjs` | Exit 0, 142 authenticated HTTP assertions on disposable PostgreSQL using the published Bellwater Tower template. The Adventure screen rendered discovery, preparation links and completion in independent Chrome profiles. Normal command handlers verified team selection, readiness, cross-owner denial, launch, real v2 moves and victory, pause/resume, fresh reconnect, history, stale and concurrent settlement and exact return. Cancellation resolved without an objective award in C1. |
| `node tests/rf3b-adventure.integration.cjs` | Exit 0, 214 authenticated assertions. Original Bellwater, skill panel, invitation lifecycle, B05 admission and historical recovery still pass. |
| `node tests/rf2c-v2-lifecycle.integration.cjs` and `node tests/invitation-dev-login.integration.cjs` | Exit 0, 116 RF.2 authenticated assertions plus RF.1.1 invitation and development login coverage. Mixed v1/v2 and v2 scheduler, reactions, replacements, and history passed. |
| `npx --no-install tsc --noEmit --incremental false` | Exit 0. Intermediate TypeScript and test selector syntax errors were corrected before the final checks. |
| `npm run build` | Exit 0 in an isolated copy with fixture environment values. Production compile, page data, static generation and trace collection passed. The initial isolated copy was placed under `node_modules`, causing Next to skip source transpilation. A retry outside that directory passed. |
| `node scripts/test-engine.mjs` and all `scripts/test-phase-7*.cjs` runners | Exit 0. All 14 engine and normalized data validators, 34 environment scenarios, and eight phase runners with 106 assertions passed. |
| `node tests/<name>.test.cjs` | All nine passed for `campaign-adventure`, `collection-sheet`, `battle-preparation`, `battle-results`, `encounter-management`, `combat-target-memory`, `saved-battle-entry`, `rf2a-legacy-compatibility`, `rf2b-v2-combat`. |
| `node tests/<name>.browser.cjs` | All five passed for Encounter Management, Battle Results, GM Center, Combat HUD and Battlefield Editor. Linked automated preparation passed at 1440 and 390 pixels with owned-team selection, Begin Battle and the Adventure return link. The prior intermittent Battlefield Editor timeout did not recur. |
| `node tests/rf3b-adventure-migration.cjs` and `node tests/encounter-archive-migration.cjs` | Both passed on PostgreSQL 17. The accepted SQL chain retained clean/upgrade parity, rollback before commit, scope constraints, prior trainer, encounter and history rows, and restore. Checkpoint C added no migration. |
| `pg_dump -Fc` and `pg_restore` | Restored the authenticated integrated adventure fixture and mixed-model RF.2 fixture into separate disposable databases. Counts and content digests matched across all 29 public tables in both restores. |
| `node scripts/audit-game-data.mjs public/data --strict` | Expected exit 1, with the same 36 findings and no changed raw data. |
| `git diff --check` and traceability integrity | Exit 0. G01–G46 remain in order. G07 is partial with the approved RF.5 deferral, and G42 retains configurable shared-storage permissions. |

### Closeout verification

| Check | Result |
| --- | --- |
| `node tests/rf3c-adventure.integration.cjs` | Exit 0, 221 authenticated HTTP assertions. Both victory flows recovered the authored tower text in Chrome. Real authenticated model 2 commands verified defeat, simultaneous-faint draw and live termination, including results history, reloaded state, scene revisits, same-ID receipt replay and rejection of fresh duplicate settlement. The draw fixture seeded low HP and Stunky’s Aftermath ability in disposable setup, then used normal combat commands. The earlier definition without authored aftermath retained its original text on cancellation. |
| `node tests/rf2c-v2-lifecycle.integration.cjs` | Exit 0, 116 authenticated assertions for model 1 history and model 2 solo and multiplayer combat. |
| `npx --no-install tsc --noEmit --incremental false` and `npm run build` | Exit 0. The production build ran in an isolated copy with fixture credentials. |
| `node tests/combat-hud.browser.cjs` | Exit 0. The roster control and options met 4.5:1 contrast in model 1 and model 2 fixtures. At 390×450 and 640×320, the individual replay and overflowing result summary kept **Continue / skip** in view. Enter dismissed the summary without submitting a command. |
| `node tests/battle-results.browser.cjs` | Exit 0. Terminal outcomes, keyboard inspection and read-only refresh passed across the existing viewport matrix. |
| `node scripts/test-engine.mjs`, `node scripts/test-phase-7e-a2.cjs` and focused regressions | 14 engine/data suites and eight phase assertions passed. The focused campaign navigation, preparation, results, saved battle entry and model 1/model 2 suites passed. |
| `git diff --check` and traceability | Passed. All 46 gameplay requirement IDs were retained. |

Authenticated evidence uses the application’s route handlers and database-backed NextAuth sessions in a loopback test shell. The owner session is a fixture, and the second profile uses the real gated Test Trainer flow. Full Discord OAuth remains an outstanding verification item separate from owner acceptance of RF.3. Browser component fixtures use mock encounter responses. B03 reaction and participant continuity, automated adventure hybrid dice under G07, and expanded GM automation remain assigned to RF.5. The comprehensive preparation and combat interface redesign remains assigned to RF.6.
