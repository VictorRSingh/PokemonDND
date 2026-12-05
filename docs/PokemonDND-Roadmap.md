# Pokémon DND — Development Roadmap

> Historical Phase 6 and Phase 7 planning record. See the [current roadmap](ROADMAP.md) for the integrated move and multiplayer milestones and the outstanding acceptance work.

**Baseline:** Phase 6 combat prototype  
**Current milestone:** Phase 7A — implemented, awaiting local integration verification  
**Source baseline:** `PokemonDND-Phase7-Baseline-20261125-210049.zip`

## Current state

Working features reported and verified during development include Discord authentication, character and Pokémon management, campaign membership and independent campaign rosters, tactical combat, initiative, movement, reactions, status effects, switching, digital/manual dice, enemy AI, difficulty settings, Fast mode and persistent informational encounter history.

Active battles are not yet fully server-authoritative. Permanent roster synchronization, XP progression, live multiplayer combat and adventure gameplay remain outstanding. The latest difficulty synchronization and history redesign still require local verification.

## Phase 7 — Persistent combat infrastructure

**Goal:** Start a battle, close the browser and resume the same authoritative encounter later.

| Package | Scope | Status |
|---|---|---|
| 7A | Database schema, persistent encounter lifecycle, authorization | Implemented; integration verification pending |
| 7B | Server-side combat actions, combatant registration, dice and AI | Planned |
| 7C | Battle HUD integration and encounter recovery | Planned |
| 7D | Secure completion, permissions and regression testing | Planned |

- [ ] 7.1 Persistent encounter database schema (implemented; verify locally)
- [ ] 7.2 Server-side encounter creation and initialization (foundation implemented)
- [ ] 7.3 Validated combat action API
- [ ] 7.4 Server-side dice and enemy AI execution
- [ ] 7.5 Persistent battle state and event logs
- [ ] 7.6 Resume interrupted encounters
- [ ] 7.7 Secure encounter completion
- [ ] 7.8 Integrate existing battle HUD with API
- [ ] 7.9 Combat regression and security testing

### Phase 7A verification

Patch: `PokemonDND-Phase7A-patch.zip`. The implementation report records 19 passing targeted assertions and syntax checks; strict compilation remains blocked by four existing RollMode errors. Live database and API integration testing remain outstanding.

Apply migration from the project root in PowerShell:

```powershell
Get-Content migrations/phase-7a.sql -Raw | docker exec -i pokemondnd-db psql -U pokemon -d pokemondnd -v ON_ERROR_STOP=1
docker exec -it pokemondnd-db psql -U pokemon -d pokemondnd -c "\d campaign_encounters"
npm run dev
```

- [ ] Migration succeeds and `campaign_encounters` exists.
- [ ] Application starts; existing battles and encounter history still work.
- [ ] Creating an encounter via the authenticated API returns HTTP 201.
- [ ] Encounter appears in PostgreSQL and persists after refresh.
- [ ] API does not expose internal RNG state.
- [ ] Verify lifecycle permissions and stale-version rejection using `docs/history/phases/phase-7a.md`.

## Phase 8 — Pokémon progression and recovery

**Goal:** Battles have lasting consequences within their campaign without changing personal Pokémon.

- [ ] 8.1 Synchronize campaign Pokémon HP and PP
- [ ] 8.2 Persistent fainted and applicable status conditions
- [ ] 8.3 Experience calculation and distribution
- [ ] 8.4 Level-up workflow
- [ ] 8.5 Stat and ability score progression
- [ ] 8.6 Learning and replacing moves
- [ ] 8.7 Evolution
- [ ] 8.8 Resting, healing and Pokémon Centers
- [ ] 8.9 Post-battle rewards interface

## Phase 9 — Encounter management and team combat

**Goal:** DMs can configure, save and launch varied encounters.

- [ ] 9.1 Enhanced encounter builder
- [ ] 9.2 Reusable encounter templates
- [ ] 9.3 Wild, trainer, gym and boss encounter types
- [ ] 9.4 Multi-Pokémon team combat improvements
- [ ] 9.5 AI target prioritization and team coordination
- [ ] 9.6 AI switching and trainer decisions
- [ ] 9.7 Encounter difficulty balancing
- [ ] 9.8 Battlefield and environment presets
- [ ] 9.9 Encounter management dashboard

## Phase 10 — Live multiplayer and DM controls

**Goal:** Multiple players participate in the same synchronized encounter.

- [ ] 10.1 Shared battle state synchronization
- [ ] 10.2 Per-player Pokémon control permissions
- [ ] 10.3 Turn notifications
- [ ] 10.4 Player presence and connection status
- [ ] 10.5 Reconnection and state recovery
- [ ] 10.6 Human DM encounter controls
- [ ] 10.7 Assisted DM recommendations and approval
- [ ] 10.8 Spectator mode
- [ ] 10.9 Multiplayer integration testing

Start with API polling; consider WebSockets if necessary.

## Phase 11 — Adventure mode

**Goal:** Explore a region, make decisions, battle, catch Pokémon and progress through a campaign.

- [ ] 11.1 Persistent adventure sessions
- [ ] 11.2 World locations and travel
- [ ] 11.3 Scene-based exploration
- [ ] 11.4 Trainer skill checks
- [ ] 11.5 Random encounters
- [ ] 11.6 Pokémon catching
- [ ] 11.7 Inventory and currency
- [ ] 11.8 NPC interactions
- [ ] 11.9 Quests and objectives
- [ ] 11.10 Adventure journal

## Phase 12 — Automated and assisted DM

**Goal:** Support human, assisted and automated DM experiences in solo and multiplayer campaigns.

- [ ] 12.1 DM decision engine
- [ ] 12.2 Rule-based event generation
- [ ] 12.3 Dynamic encounter generation
- [ ] 12.4 NPC behavior and dialogue
- [ ] 12.5 Optional Ollama/Gemini storytelling
- [ ] 12.6 Persistent narrative context
- [ ] 12.7 Assisted DM approval workflows
- [ ] 12.8 DM mode switching
- [ ] 12.9 Optional n8n workflow integration

Keep core rules deterministic; language models are optional storytelling tools.

## Phase 13 — World content and campaign tools

- [ ] 13.1 Region and location editor
- [ ] 13.2 Map creation tools
- [ ] 13.3 NPC and trainer editor
- [ ] 13.4 Quest builder
- [ ] 13.5 Shops and item management
- [ ] 13.6 Gym leaders and badges
- [ ] 13.7 Campaign story templates
- [ ] 13.8 Custom rules and homebrew content
- [ ] 13.9 Campaign import and export

## Phase 14 — Polish, testing and deployment

- [ ] 14.1 Consistent application-wide design
- [ ] 14.2 Mobile responsiveness
- [ ] 14.3 Accessibility
- [ ] 14.4 Performance optimization
- [ ] 14.5 Full combat rules audit
- [ ] 14.6 Security and permission audit
- [ ] 14.7 Database backups and recovery
- [ ] 14.8 End-to-end testing
- [ ] 14.9 Docker production deployment
- [ ] 14.10 Player onboarding and documentation

## Release milestones

| Release | Phases | Deliverable |
|---|---|---|
| v0.1 | 6 | Combat prototype (current baseline) |
| v0.2 | 7–9 | Persistent battle simulator |
| v0.3 | 10–11 | Multiplayer Pokémon DND |
| v0.4 | 12 | Automated Pokémon DND |
| v1.0 | 13–14 | Complete application |

## Architecture and development principles

- Reuse the existing combat engine rather than rewrite it.
- Authenticate and authorize combat actions on the server; never trust arbitrary client-reported HP, PP or XP.
- Persist encounter state and events with concurrency protection.
- Preserve independent campaign Pokémon and personal rosters.
- Preserve human, assisted and automated DM modes, player agency and manual dice support.
- Keep Fast mode independent of combat rules and difficulty.
- Use cohesive implementation packages, targeted tests, syntax validation and local gameplay verification before advancing.
- Maintain a current source baseline and provide migration instructions and verified patch archives.
- Report incomplete work and test blockers explicitly.

## Next action

Complete Phase 7A local verification, then proceed to Phase 7B. This roadmap records the agreed plan and reported implementation status; it is not a fresh source-code audit.
