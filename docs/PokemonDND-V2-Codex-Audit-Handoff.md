# PokémonDND v2.0 — Gameplay specification and Codex audit assignment

Date: 2026-11-28 | Stage 2: read-only architecture audit

## Mission
Transform the application from a battle management tool into a cooperative Pokémon tabletop RPG. This assignment is investigation only: do not implement the refactor or fix bugs yet. Preserve the existing repository, working tree, accounts, trainers, Pokémon, memberships and historical battles. Write audit documentation only; do not modify application source, dependencies, migrations, configuration or live database. Do not commit, push or deploy without approval.

Baseline reference: PokemonDND-Refactor-Baseline-20261128-131051.zip (post UX.9). In Codex use the actual local repository, record branch, HEAD and dirty status, and report differences from the baseline if known. Never reset user changes. Read AGENTS.md and existing project documentation first. Treat the following requirements as the new target, not claims about current functionality.

## Confirmed gameplay requirements (46)

### Combat
- G01 Pokémon-only tactical combat; trainers have no battlefield tokens, initiative or direct combat turns.
- G02 Multiple active Pokémon per trainer.
- G03 No universal fixed active limit; bounded by available travelling team and applicable encounter rules.
- G04 Tactical grid-based combat.
- G05 Individual Pokémon initiative.
- G06 Voluntary switching consumes outgoing Pokémon's action.
- G07 Hybrid manual and automatic dice rolls.
- G08 Combat bag access configurable per encounter.
- G09 Additional deployment during combat configurable per encounter.
- G10 Free replacement of fainted Pokémon from reserves.
- G11 Newly deployed Pokémon roll individual initiative; first turn no earlier than next round.
- G12 Preserve existing D&D-style action, bonus action, movement and reaction economy.
- G13 Preserve existing move resource rules; audit their actual semantics.

### Trainers and progression
- G14 Trainers own Pokémon, roleplay and perform out-of-combat skill checks.
- G15 Maximum six Pokémon per travelling team.
- G16 Independent campaign copies of imported Pokémon.
- G17 Capture during or outside combat.
- G18 Participants receive full XP; reserves receive reduced XP.
- G19 Automatic leveling, player-confirmed evolution.
- G20 Trainer levels, skills and proficiency progression.
- G21 Reserve XP multiplier configurable per campaign, default 50%.
- G22 Trainer XP from adventure objectives, skill challenges and story milestones.
- G23 Retain existing D&D-style trainer attributes and adapt skills.

### Campaign and exploration
- G24 Story, exploration and battles.
- G25 Structured and open-ended campaigns.
- G26 Interactive world map and narrative scenes.
- G27 Prebuilt and custom regions.
- G28 Random and player-initiated encounters.
- G29 Time and weather configurable per campaign.
- G30 Party travels together; independent local actions allowed.
- G31 Import existing trainers/Pokémon or create new ones, configurable by owner.
- G32 Classic, Tabletop RPG, Hardcore and Custom campaign presets.
- G33 Selectable actions plus custom free-text actions.
- G34 Automatic saves plus DM-created checkpoints.

### Multiplayer and DM
- G35 Rule-based automated DM; optional AI storytelling, no mandatory LLM.
- G36 Configurable multiplayer story decision policies.
- G37 Configurable disconnected-player behavior.
- G38 Human/automated DM switching at safe transition points.
- G39 Configurable late joining.
- G40 Configurable voting ties and timeouts.
- G41 Optional consensual PvP.

### Economy and consequences
- G42 Individual inventories plus shared party storage.
- G43 Trading configurable per campaign.
- G44 Healing and recovery configurable per campaign.
- G45 Optional permanent Pokémon death campaign rule.
- G46 Configurable battle defeat consequences.

## Target experience and proposed architecture constraints
Campaign → optional chapter → adventure → scene → encounter → optional battle → outcome. Locations and world state persist across scenes. An encounter need not become combat. Continue Adventure resolves authoritative state and routes to the correct screen, including preparation, readiness, combat, results and exploration. Player navigation: Adventure (map and scenes), Party (trainer and members), Pokémon (team and storage), Bag (inventory and trading), Journal (history and objectives). Separate role-restricted DM Studio and settings. Keep sandbox outside campaigns. Prefill teams and automate encounter configuration where appropriate; ordinary players should never manipulate snapshot versions or server synchronization. Preserve navy/gold identity as a proposed visual direction, not a final UI specification.

Use shared single/multiplayer services, server-authoritative validated commands, ownership and turn authorization, atomic inventory/trade/reward transactions, idempotency, reconnect recovery and historical compatibility. AI may suggest narrative or commands but cannot directly mutate authoritative state. Unsupported free-text actions without AI require explicit handling. Core invariants cannot be bypassed by policies or DM rulings. Presets populate defaults; exact preset values remain open. Do not assume new infrastructure or rewrite the stack without evidence.

## Audit packages (execute all six)

### A.1 Repository and dependencies
Record branch, HEAD, dirty status, stack versions, scripts, routes, module boundaries, documentation and test inventory. Read AGENTS.md and project state, architecture, decisions, game rules, testing and roadmap documents where present. Distinguish documented intent from implemented behavior.

### A.2 Campaign and routing — critical defect
Reported symptom: after creating a recent adventure/encounter, navigating to setup shows a broken page with legacy sandbox preparation controls rather than the intended persistent encounter experience. Trace actual create request, response IDs/status, navigation URL/query, route hydration, API fetch, authorization, loading/error handling, state initialization and render branches. Compare create, resume, direct URL, refresh and multiplayer join flows. Inspect CreateEncounter.tsx and battle.tsx if present; verify rather than assume prior hypotheses. Identify exact source paths and line ranges, causal chain, minimal reproduction and proposed fix boundaries. Distinguish static evidence from runtime reproduction. If runtime reproduction requires unavailable credentials or services, record blocker; do not touch production.

### A.3 Combat and rules
Trace combatant unions, trainer dependencies, initiative, action economy, targeting, movement, reactions, dice, move resources, switching, fainted replacement, AI and completion. Identify all trainer-combat dependencies and historical compatibility needs. Examine entry initiative and repeated deployment exploits, multiple active Pokémon, capture and resource semantics. Identify reusable pure rules and tests.

### A.4 Database and progression
Inspect schema, migrations, ownership, campaign copies, snapshots, events, history, XP, leveling, evolution, inventories and transaction boundaries. Identify gaps for adventures/scenes/world locations and policy persistence. Propose additive migration and rollback strategy without writing migrations. Address historical trainer combat, checkpoint restoration after trades/captures/rewards, idempotency and existing data preservation.

### A.5 Multiplayer and authorization
Trace session/auth, membership, roles, owner/DM permissions, command validation, turn ownership, concurrency/version conflicts, synchronization transport, reconnect, readiness, late join and disconnect behavior. Examine shared party decisions, safe DM transitions, PvP consent and large battle performance. Identify security and consistency risks with evidence; do not expose secrets.

### A.6 UI and technical debt
Inventory player and DM routes, duplicate preparation interfaces, sandbox leakage, oversized components/hooks, redundant state and dead paths. Trace the player journey from campaign creation to results. Identify reusable components and boundaries for separating adventure, preparation, battle and outcomes. Propose navigation simplification; no UI implementation yet.

## Deliverables
Create docs/v2-audit/ (or compatible non-conflicting documentation directory). Do not overwrite existing canonical docs without approval.

1. GAMEPLAY_SPEC_V2.md — copy all G01–G46 and target experience from this handoff.
2. ARCHITECTURE_AUDIT.md — findings organized A.1–A.6, severity, evidence, impact, recommendation and confidence.
3. BUG_REGISTER.md — reproduction, expected/actual behavior, source trace, confirmed vs suspected causes, proposed regression tests.
4. REQUIREMENTS_TRACEABILITY.md — exactly one row per G01–G46: requirement, current status (implemented/partial/missing/conflicting/unverified), source evidence, gap, proposed work and verification.
5. REFACTOR_INVENTORY.md — preserve/refactor/replace/retire decisions with dependencies and risks.
6. DATA_MIGRATION_PLAN.md — preliminary additive schema strategy, backfill, compatibility, rollback and validation; no executable migration.
7. TARGET_ARCHITECTURE.md — preliminary domain boundaries, lifecycle/state machines, routes, service contracts, policy precedence and synchronization options. Clearly label proposals.
8. REFACTOR_ROADMAP.md — preliminary staged work with dependencies, acceptance tests and approval gates; prioritize routing defect and Pokémon-only combat foundation. Do not implement.

## Verification and reporting
Use exact repository-relative paths and line ranges for source claims. Run existing non-mutating checks/tests only when dependencies and isolated environment are available; inspect scripts first. Do not install packages, apply migrations, start production services or use production credentials. Record exact commands and outcomes; never report unrun tests as passed. Distinguish observed defects, inferred risks and unverified hypotheses. Record blockers and open decisions (capture formula, XP curves, proficiency, preset values, checkpoint semantics, safe DM transitions, synchronization choice). Do not introduce a new gameplay questionnaire.

Acceptance: all six packages addressed; all 46 IDs traced; routing bug causal chain established or explicitly blocked; historical data risks identified; source unchanged (compare git status before/after, account for audit docs); deliverable paths listed. Return concise executive summary, top findings, test results, blockers and recommended next approval gate. Stop after audit and wait for review.
