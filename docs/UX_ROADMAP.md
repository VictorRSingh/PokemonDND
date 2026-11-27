# Player experience roadmap

Phase 7E A.2 acceptance is temporarily paused at checkpoint `6fbc90f`. UX.0 is a documentation and source-review milestone. The stages below are proposals pending design approval.

## Proposed visual direction

Use a Pokémon tabletop field journal and battle-table style. Campaigns have distinct scene artwork or subdued backgrounds. Trainer identity and Pokémon sprites carry the roster views. Keep a high-contrast, compact field HUD with one visually dominant next action and supporting controls grouped by context. Use original or project-authorized art with sprite and portrait fallbacks. Keep environmental effects and dice motion readable with reduced motion enabled. Use type and icons to clarify identity, state and action.

Design review should show campaign selection, HQ with and without a trainer, a shared lobby with empty and populated rosters, the Pokémon selector, and one combat HUD on desktop and a narrow viewport. Use [player journeys](PLAYER_JOURNEYS.md) as the scenario list.

## Proposed implementation order

| Step | Scope | Acceptance evidence |
| --- | --- | --- |
| UX.1 | Approve visual language and shared patterns for actions, cards, HP, loading, errors, dialogs, portraits, and campaign navigation. Prototype before application edits. | Desktop and narrow layouts reviewed. Keyboard order, focus visibility, text readability and reduced-motion behavior specified. |
| UX.2 | Fix the route to play and team-selection discovery. Make shared encounter entry visible, highlight roster prerequisites in HQ and lobby, and make saves, cap and readiness feedback local. | Two accounts reach the same encounter, select active/reserve Pokémon and ready without using the technical recovery picker in the normal path. Empty-roster cases give an actionable explanation where the backend supports one. |
| UX.3 | Rework campaign list/create/join/HQ, party and settings around the approved journey. Reuse shared components and keep manager settings contextual. | New and returning players can find their campaign, invite or join, locate their trainer and reach the next playable step. Signed-out invite flow tested. |
| UX.4 | Refine battlefield, combat HUD, GM tools, dice presentation, results and journal. | Player and observer can see whose turn it is; GM tools remain role-aware; identical server state is recoverable across browsers. History is reachable from HQ and results. |
| UX.5 | Resume A.2 two-browser acceptance against the resulting UX baseline and rerun existing regression tests. | Record desktop/narrow, keyboard, mobile touch, pending dice, reload, role and ownership results. Track existing functional limitations separately. |

## Implementation boundaries

Preserve server-side authorization, state/version checks, encounter persistence, role boundaries, readiness semantics, and the separation of campaign and personal records. Use the current APIs where possible. Changes to encounter discovery APIs, roster acquisition, DM approval, reaction handoff, ownership recovery or progression require explicit scope. Evaluate core flows before cosmetic expansion.

## UX.1 and UX.2 campaign entry implementation

The approved field-journal design is implemented on `/campaigns`, `/campaigns/create` and `/campaigns/join`. The adventure menu uses real saved campaigns, party information and the current member's campaign Pokémon previews through existing authorized endpoints. The original reference is at [game-ui-concept.png](design/game-ui-concept.png). Original landscape art supports the menu and cards, and existing Discord avatars and Pokémon sprites provide player identity when available.

Campaign continuation opens Campaign Headquarters. Advanced creation settings remain available in a collapsible section. The invitation form accepts the full link or its code and preserves the invitation through sign-in. The remaining UX.2 shared-lobby discovery and team-selection work is outside this package. Phase 7E A.2 browser acceptance stays paused, and UX.3 requires approval.

## UX.3 headquarters implementation

UX.1 and UX.2 visuals and the hybrid RPG headquarters V2 direction are approved. Headquarters reuses the game layout and landscape with a sticky campaign sidebar, responsive navigation, trainer showcase, contextual battle action, party panel, campaign team previews and collapsed GM tools. CampaignLayout, NextAdventureCard and CampaignTeamPreview separate layout, decision and roster presentation.

Next action checks campaign access and status, then trainer and roster prerequisites for players. A single eligible saved battle gets a direct action. Multiple open battles require explicit selection. Completed battles do not take precedence over open encounters or GM preparation. The URL carries the saved encounter ID, and unavailable links offer recovery without opening the sandbox. Party trainer names come from the existing membership response. Pokémon preview HP is the saved campaign-roster value. Deployment badges are shown when one open encounter can be used as context.

Trainer artwork uses the existing Discord avatar or initials. Saved trainer progression and standalone inventory remain unavailable. Roster guidance uses saved HP, and the battle engine still validates actual registration. UX.4 requires explicit approval. Phase 7E A.2 acceptance stays paused.

## UX.3.1 headquarters refinement

The conditional UX.3 approval led to a compact bottom navigation on smaller screens. Home, Battle, Team, Trainer and More remain reachable from the bar. Party, inventory information, the journal, campaign rules, and applicable tools are available from More. The desktop sidebar remains in place. Campaign management and sandbox entry now sit in contextual dialogs; the default view is the campaign identity, trainer, next adventure, party and Pokémon.

Every Choose Your Trainer action opens the same modal. Create and Import use the existing campaign trainer API and explain the fresh-trainer and import limits. Team previews use larger sprites, saved HP, and actual deployment badges where available. When several saved battles exist, expanding a row loads its real encounter kind and any registered allies or opponents using the existing protected detail endpoint. The direct battle URL and recovery behavior are unchanged.

UX.4 and live Phase 7E A.2 acceptance remain pending approval.

## UX.4 trainer and Pokémon collections

UX.4A–E are implemented and awaiting authenticated manual acceptance. Campaign Pokémon and trainer profiles live at `/campaigns/[id]/pokemon` and `/campaigns/[id]/trainer`, with headquarters links, the desktop sidebar and the mobile bottom bar. The Pokémon sheet is shared with the personal trainer route. Trainer setup uses the existing campaign API and can preview the selected personal trainer's Pokémon count before copying.

Personal creation, deletion and HP editing retain their existing routes. The personal sheet also saves nickname changes through the existing personal Pokémon PATCH API. Campaign collection records have no roster edit endpoint. Encounter deployment remains in the arena. UX.5 is battle preparation and UX.6 is the combat HUD. Both require separate approval. Phase 7E A.2 remains paused.

## UX.5 multiplayer battle preparation

UX.5A–E are implemented in the local working tree and awaiting authenticated acceptance. The approved reference is [UX5-Battle-Preparation.html](design/UX5-Battle-Preparation.html). The implementation follows its illustrated header, party-led columns, preparation dialogs and launch bar. The local simulation and illustrative content were replaced by actual campaign members, rosters, encounter combatants, and the existing sprite and registry data.

The persistent 15×15 grid, versioned deployment commands, readiness ownership and authorized launch remain in place. Deployment, enemy and battlefield edits all save immediately. The map therefore uses Apply and Close with no draft rollback. The preview and keyboard coordinate controls use the existing terrain and placement commands. Start opens the existing combat HUD for the same saved encounter. UX.6 combat presentation, UX.7 results/history and UX.8 GM refinement remain separate. Phase 7E A.2 stays paused.

## UX.5.1 battlefield editor

Implemented in the local working tree and awaiting authenticated acceptance. The wider setup editor uses illustrated combatant cards and map tokens, placement and terrain modes, named brushes, fit and zoom views, and a compact legend. Advanced Controls contains keyboard-friendly coordinates and map export. Each edit saves immediately through the existing versioned encounter command. Rejected edits leave the board at its last confirmed state while the existing conflict handling refreshes the encounter. Phase 7E A.2 remains paused.

## UX.5.2 compact battlefield editor

Implemented locally. The editor fits the board to the measured space between its toolbar and footer. At zoom levels above Fit to View, the map scrolls independently. Placement supports mouse and touch dragging from cards or tokens, alongside click and keyboard placement. A drag submits at most one existing versioned placement command. A newer encounter snapshot cancels an in-progress drag. Authenticated multiplayer acceptance remains pending, and Phase 7E A.2 stays paused.

## UX.6 immersive battlefield and combat HUD

The approved [Layout B prototype](design/UX6-Combat-HUD-Immersive.html) guides the active arena. UX.6A adds the measured battlefield, movement routes and drag placement through tactical movement. UX.6B adds interactive initiative portraits and turn ownership. UX.6C adds the bottom action bar and contextual moves and utilities. UX.6D adds explicit target selection and keeps the existing dice and opportunity-resolution paths. UX.6E adds combatant inspection and reserve selection. UX.6F adds the contextual combat log and GM controls. UX.6G covers viewport fit, touch and keyboard inputs. Authenticated acceptance remains pending. Phase 7E A.2 stays paused. UX.7 results/history and UX.8 broader GM work remain separate.

### UX.6.1 combatant visibility and mobile HUD

The local HUD now keeps token art and HP above the movement overlay. The compact map toolbar and two-row mobile action bar preserve the Layout B composition. GM and Log actions are available under More. UX.6 remains under authenticated acceptance review. Phase 7E A.2 stays paused.

## UX.7 battle results and adventure journal

UX.7A–D are implemented against [the approved results and journal prototype](design/UX7-Battle-Results.html) and await authenticated acceptance. The arena offers View Results after completion. Illustrated outcome, final combatant, performance, timeline and progression views share one presentation with local sandbox results. The journal adds server-scoped search, filters, pages and a selected encounter preview. UX.6 acceptance remains recorded separately. Phase 7E A.2 stays paused.

### UX.7.1 results consistency and combat action access

Results and journal share campaign navigation and a 1200 px responsive shell. The active HUD exposes move and trainer actions permanently between the battlefield and the existing turn HUD. Authenticated acceptance remains pending. Phase 7E A.2 stays paused.

## UX.7.2 encounter management

Implemented locally and awaiting authenticated manual acceptance. The campaign Battle link opens the saved encounter management page. Headquarters and Battle share one create controller. Preparing and ongoing encounters keep their saved identities. Campaign Journal holds completed entries. Phase 7E A.2 stays paused.

### UX.7.3 battle readiness, target memory and scenery

The preparation checklist shows the existing start requirements and links to available controls. Hostile target preferences stay with the controlled combatant in the active encounter. The shared adventure scenery is viewport-anchored while results and journal content scroll over it. Authenticated acceptance remains pending. Phase 7E A.2 stays paused.

### UX.8 GM interface

UX.8A–G branch from the UX.7 baseline `ac2c348`. The [approved prototype](design/UX8-GM-Interface.html) now has a real counterpart at `/campaigns/[id]/gm`, with six URL-addressable sections. Overview and Encounter Management use existing saved encounters. The Bestiary edits only an explicitly selected preparation. Party uses campaign roster visibility, DM Settings uses existing campaign and encounter options, and Live Encounter opens the existing HUD for the exact encounter.

UX.8B is partial. Lifecycle management and ownership indicators are implemented. Owned removal is blocked pending a durable archive design and separate approval. UX.8A and C–G are implemented and await authenticated acceptance. Phase 7E A.2 remains paused. UX.9 follows UX.8 acceptance and explicit approval.

### UX.8.1 durable encounter archive

Packages A–F add the schema, authorized state transitions, archive-aware queries, GM archive management, polling and regression coverage. The Next.js Pages Router links and UX.8 design carry forward. The GM Encounters view provides archive and restore, while Battle management links directly to it. Completed history remains readable. Browser and isolated migration fixtures were exercised. Authenticated UX.8 acceptance remains pending.

### UX.9 final polish

A–D cover visual parity, navigation, compact layouts and stale-state feedback. E–F cover native-dialog keyboard access, accessibility-tree and reduced-motion checks, and measured single-flight polling. G exercises the available local fixture journeys and signed-out paths. Full authenticated acceptance is pending. The UX.8/8.1 archive rules, role boundaries and historical results remain in place.
