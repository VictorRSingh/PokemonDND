# Proposed target architecture

This design extends the existing Pages Router, services, pure engine and PostgreSQL boundaries. It requires approval before implementation. The immediate routing repair can ship independently.

## Domains and ownership

| Domain | Authoritative responsibility |
| --- | --- |
| Campaign and identity | Active membership and roles, invite eligibility, policy versions, DM authority and campaign lifecycle. Trainer is a player-owned campaign character for roleplay, skills, team and inventory. |
| Adventure and world | Optional chapters, encounters inside scenes, region templates and campaign locations, shared travel, clock/weather, objectives and decision windows. Local player actions are scoped to the current scene and do not move the party. |
| Encounter | Optional battle and preparatory team selection, ready state, battle policies, transition to outcome or noncombat resolution. Track authorized participation separately from campaign membership. |
| Battle | Pokémon actors, grid, independent initiative and resources, entry eligibility and deterministic combat. Trainer identity is ownership metadata. Controller identity can change at policy-authorized transitions without changing ownership. |
| Progression and economy | Campaign-only roster/storage, capture, recovery, trade, participant/reserve and trainer XP, evolution and defeat consequences. Inventory and ownership mutations settle atomically. |
| Journal and DM Studio | Role-sensitive projections of adventure facts and historical outcomes. DM authoring, votes, adjudication, checkpoint and settings commands go through the same server validators. |

## Lifecycle contracts

- Campaign → optional chapter → adventure → scene → encounter → optional battle → outcome. An exploration or social scene can resolve directly and append an outcome before selecting the next location or scene.
- Encounter prep → ready/eligible → active battle or noncombat resolution → outcome → continue. Active battles can pause, resume and terminate under authorized transitions. Archive remains a visibility property and completed results remain readable. World and battle changes share explicit settlement identities.
- Travelling team slots are separate from battle deployment. New actors must be roster-backed or authorized generated opponents, unique within battle, eligible under policy and placed legally. Entry rolls use the deterministic RNG contract and set earliestTurnRound to at least the next round. Preserve per-round action and reaction constraints across recall. Approve whether a returning Pokémon keeps its original roll and how pending actors count for survival before implementing. No policy or manual ruling may bypass ownership, one actor identity, currency conservation or action eligibility.
- A vote opens with a frozen eligible set and revision. Ballots and timeout commands resolve once under the chosen decision policy. Reconnect reads pending decisions and status. Only a quiescent, policy-approved transition can switch DM mode. A pending dice request, open reaction, unsettled result or active vote must be resolved or explicitly canceled under approved semantics.
- Disconnect policies operate on server-observed presence expiry and do not infer disconnection from UI close. Distinguish transient offline, inactive membership and controller reassignment. Consent for PvP comes from each eligible participant with an auditable record and expires on material match changes.

## Routes and contracts

| Proposed entry | Contract |
| --- | --- |
| Campaign menu → Adventure | Continue uses a server projection of the authenticated player's next applicable route. Resolve missing trainer/team, open choice, preparation/readiness, active/paused battle, unviewed outcome and exploration as explicit outcomes. Archived and unauthorized targets yield typed recovery screens. |
| Campaign /adventure, /party, /pokemon, /bag, /journal | Keep durable selection in route or server state where it alters the destination. Enforce campaign-configured shared storage permissions on reads and mutations. Scope individual inventory to its owner. Expose travel, objectives, party and collection via purpose-built views. |
| Campaign /encounters/{id}/prepare, /battle, /results under the same encounter identity | Resolve phase on direct entry, refresh and reconnect. Support current /campaigns/{id}/battle?encounter={id} through compatibility resolution. Reuse board and combat presentation. Keep manager intervention in role-gated surfaces. |
| Campaign /studio and /settings | Studio manages world, encounters, decisions and checkpoint requests. Settings manages versioned policies and role-restricted controls. Preserve existing GM deep links through adapters. |
| /sandbox | Local-only practice and authoring tools with shared pure rules and no campaign writes. |

Use existing API validation plus typed domain commands with scope, target ID, expected revision and idempotency key supplied by the client library. The server resolves principal, membership, policy and authoritative state. Return accepted revision and outcome, or a typed conflict, forbidden, unavailable or pending decision state. A duplicate committed command returns its recorded receipt. Recovery never applies an old command to a different snapshot silently. Revision handling belongs in the session layer.

## Policy precedence and transport

Hard invariants and authorization precede campaign policy, allowed encounter overrides, and scoped rulings. Presets only populate campaign defaults. Snapshot policy governing an active encounter so edits have explicit effective boundaries. Rule-based DM/player actions use the same command entry points. Optional AI can suggest narration or a candidate command without write credentials. Unsupported custom text is queued for authorized adjudication where available or returns a clear unsupported outcome. Core play should function without an LLM.

Start by evaluating polling with coherent snapshot/event revisions, bounded deltas, backoff, catch-up and indexed cursors. This reuses current infrastructure and allows refresh fallback. Compare SSE for server-to-client hints after measuring concurrency and hosting compatibility. Consider WebSockets only if measured interaction cadence and deployment fit justify bidirectional transport. Every transport uses the same receipts and authoritative state. No required new infrastructure is established by the audit.

## Decisions pending

Capture formula and defeat/recovery/permadeath consequences, XP thresholds and rounding, trainer proficiency/skills, exact preset values, entry reroll eligibility and replacement placement, checkpoint crossing semantics, consent withdrawal, safe DM transitions, launch/start definitions, presence timeouts and synchronization choice require approval. Use the local tabletop references in `docs/GAME_RULES.md:3–14` and `docs/game-data/canonical-game-data.md:3–5` with explicit v2 project rulings where needed.
