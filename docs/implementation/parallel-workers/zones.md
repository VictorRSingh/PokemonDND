# Worker: Persistent zones and recurring effects

Branch: feat/move-zones

Read WORKER-RULES.md, AGENTS.md and ../Normalized-Pending-Moves.md from the checkout. Start by verifying git status and branch. This is the exclusive assigned move list (16 IDs). You are authorized to implement and commit only these moves and supporting mechanics on your branch, using the shared rules. Do not expand into other groups.

First candidates: diamond-storm, hail, sandstorm, magma-storm, sludge-bomb, defog.

Own serializable persistent zone creation, point geometry, once-per-turn entry/tick identity, expiration and concentration cleanup, movement triggers and save/damage/healing integration. Start with non-grounding zones; terrain, Gravity and Ion Deluge depend on states/types; keep those pending until shared prerequisites are merged. Do not add separate effective-type or grounding systems. Wonder Room must remap all saves, not just one resolver.

## Assigned IDs

- defog
- diamond-storm
- electric-terrain
- grassy-terrain
- gravity
- hail
- ion-deluge
- magic-room
- magma-storm
- misty-terrain
- psychic-terrain
- rototiller
- sandstorm
- sludge-bomb
- smokescreen
- wonder-room

Write your report to docs/implementation/parallel-workers/report-zones.md. Include exact completed/pending IDs, shared contract names/paths, dependency blockers, tests and commit hashes. No merge to main.
