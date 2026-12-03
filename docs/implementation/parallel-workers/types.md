# Worker: Dynamic types and abilities

Branch: feat/move-types

Read WORKER-RULES.md, AGENTS.md and ../Normalized-Pending-Moves.md from the checkout. Start by verifying git status and branch. This is the exclusive assigned move list (23 IDs). You are authorized to implement and commit only these moves and supporting mechanics on your branch, using the shared rules. Do not expand into other groups.

First candidates: forests-curse, soak, trick-or-treat, conversion, reflect-type, hidden-power, flying-press.

Own temporary effective type/ability resolution, type-derived STAB, resistance/immunity and suppression, restoration/recall, validated type/ability choices and dynamic damage typing. Inspect existing single selected ability model; do not fabricate multiple slots or mutate species/catalog definitions. Supply pure effective-type/ability query contracts for states and zones. Defer ambiguous typing, item tables and Transform if not fully supported. No duplicate grounding store or persistent-zone scheduler.

## Assigned IDs

- burn-up
- camouflage
- conversion
- conversion-2
- electrify
- entrainment
- flying-press
- forests-curse
- hidden-power
- judgment
- multi-attack
- natural-gift
- reflect-type
- revelation-dance
- role-play
- simple-beam
- skill-swap
- soak
- techno-blast
- transform
- trick-or-treat
- weather-ball
- worry-seed

Write your report to docs/implementation/parallel-workers/report-types.md. Include exact completed/pending IDs, shared contract names/paths, dependency blockers, tests and commit hashes. No merge to main.
