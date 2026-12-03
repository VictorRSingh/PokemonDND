# Worker: Charge and release

Branch: feat/move-charge

Read WORKER-RULES.md, AGENTS.md and ../Normalized-Pending-Moves.md from the checkout. Start by verifying git status and branch. This is the exclusive assigned move list (24 IDs). You are authorized to implement and commit only these moves and supporting mechanics on your branch, using the shared rules. Do not expand into other groups.

First candidates: focus-punch, freeze-shock, ice-burn, razor-wind, solar-blade, solar-beam.

Own charge/release scheduling, stored activation state, PP debit exactly once, cancellation, legal release actions and optional delayed releases. Start with ordinary concentration charges before delayed and unusual moves. For Bounce, Dig, Dive, Fly, Phantom Force, Shadow Force and Sky Drop, do not invent a second untargetability/grounding system; coordinate the release contract with states and leave those moves pending until required states/placement are integrated. Do not implement other workers' IDs.

## Assigned IDs

- beak-blast
- bide
- bounce
- dig
- dive
- doom-desire
- fly
- focus-punch
- freeze-shock
- future-sight
- ice-burn
- outrage
- phantom-force
- razor-wind
- shadow-force
- shell-trap
- skull-bash
- sky-attack
- sky-drop
- solar-beam
- solar-blade
- swords-dance
- vital-throw
- wish

Write your report to docs/implementation/parallel-workers/report-charge.md. Include exact completed/pending IDs, shared contract names/paths, dependency blockers, tests and commit hashes. No merge to main.
