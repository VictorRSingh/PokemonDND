# Worker: Dynamic types and abilities

Branch: feat/move-types

Current shared baseline: **520/673 executable, 153 pending** after first-wave integration. Read WORKER-RULES.md, AGENTS.md, ../Normalized-Pending-Moves.md and your report-types.md before editing. The report is historical, not the current coverage audit. Exclusive pending IDs: 18. Completed in first wave: forests-curse, reflect-type, soak, trick-or-treat, worry-seed.

First candidates: conversion, hidden-power, flying-press, simple-beam, entrainment, role-play, skill-swap.

Reuse the merged combatant-local effective typing and ability overrides. Implement validated selected-type/ability choices and deterministic damage typing within your assigned scope. Check all necessary consumers, including the merged grounding and zone paths. Do not mutate shared species, invent extra ability slots or silently resolve source conflicts.

## Exclusive remaining IDs

- burn-up
- camouflage
- conversion
- conversion-2
- electrify
- entrainment
- flying-press
- hidden-power
- judgment
- multi-attack
- natural-gift
- revelation-dance
- role-play
- simple-beam
- skill-swap
- techno-blast
- transform
- weather-ball

Write subsequent milestones to report-types.md. Missing shared infrastructure within your assigned scope is the task, not a reason to stop. Work in independently verified, locally committed functional milestones. Defer only moves with a genuine unresolved dependency or source conflict. Do not merge or push.
