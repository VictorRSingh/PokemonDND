# Development history

Reconstructed from local Git history, migrations, phase reports, tests and source. Commit IDs identify historical changes. Phase reports describe development evidence, and working-tree implementation status is given separately. See [Project state](PROJECT_STATE.md) for current verification.

| Milestone | Local evidence |
| --- | --- |
| Character and Pokémon generator | Initial application at `e0e6719`; sheet and move refinements at `ac8cc5a`. |
| Authentication and personal persistence | Discord OAuth and Drizzle at `d6e4f21`, protected UI at `ddbc857`, personal trainer and Pokémon schema at `1fce4d8`. Generated migrations 0000–0001 cover these tables. |
| Campaign foundation | `3bb11a4` adds campaign schema and migration 0002. `84cb1e0` and `98df1f2` add campaign CRUD and administration. `c676f35` hardens invitations and `6362656` adds archival/deletion controls. |
| Canonical data and rules engine | Normalization and reference docs trace species, moves, abilities and natures. Phase 5 engine docs cover deterministic random, turn resources, status effects, replacement and outcomes. `0ae5a54` records engine outcomes/termination and `98704e8` covers engine readiness validation. |
| Phase 6 battle prototype | `16f9ebf` adds playable roster/sandbox combat. `30f9ae1`, `e67541d`, `8b75d76`, and `912fce7` cover tactical reactions, trainer actions, expanded actions and group encounters. `6d79ebb`, `3a8e5f7`, and `56fd810` cover dice modes/presentation and map editing. The phase 6.5.9 SQL in the working tree adds encounter history storage. |
| Phase 7A and 7B | Working-tree SQL and phase runners cover versioned encounter lifecycle, event details and server-side combat commands. |
| Phase 7C and 7D | Working-tree notes, arena and services cover server-backed HUD, recovery, difficulty behavior and authoritative completion history. Migration 7D adds history source. |
| Phase 7E A, A.1 and A.2 | Working-tree migration and tests cover lobby ownership/readiness, scoped rosters and override policy, then immediate-save team editing, enemy management and the battlefield drawer. Browser acceptance remains open. |

The handoff baseline is branch `feat/core-rules-engine` at `677e50f` plus local changes. A Git commit title, historical assertion count or a phase plan is insufficient evidence of deployed behavior.
