# Worker: Grounding and untargetable states

Branch: feat/move-states

Read WORKER-RULES.md, AGENTS.md and ../Normalized-Pending-Moves.md from the checkout. Start by verifying git status and branch. This is the exclusive assigned move list (11 IDs). You are authorized to implement and commit only these moves and supporting mechanics on your branch, using the shared rules. Do not expand into other groups.

First candidates: smack-down, thousand-arrows, telekinesis, hyperspace-hole, teleport.

Own raised/grounded/untargetable predicates, Ground immunity exceptions, movement and legal placement, including attack eligibility across commands and AI. Use effective typing from types when integrated; implement native typing compatibility without creating another type override store. Supply explicit contract for charge workers (enter/leave state, move ID, source/expiry and legal target exceptions). Do not implement charge-owned moves or Swift; test isolated state fixtures. Defer source conflicts or wild-flee cases that cannot be fully handled.

## Assigned IDs

- earthquake
- fissure
- hyperspace-hole
- magnitude
- sky-uppercut
- smack-down
- spacial-rend
- splash
- telekinesis
- teleport
- thousand-arrows

Write your report to docs/implementation/parallel-workers/report-states.md. Include exact completed/pending IDs, shared contract names/paths, dependency blockers, tests and commit hashes. No merge to main.
