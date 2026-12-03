# Worker: Multi-target selection

Branch: feat/move-targets

Read WORKER-RULES.md, AGENTS.md and ../Normalized-Pending-Moves.md from the checkout. Start by verifying git status and branch. This is the exclusive assigned move list (10 IDs). You are authorized to implement and commit only these moves and supporting mechanics on your branch, using the shared rules. Do not expand into other groups.

First candidates: dual-chop, gear-grind, origin-pulse, precipice-blades, twineedle, zing-zap, fire-blast.

Own the targetIds command contract and validation through V1/V2, API and UI, deterministic per-target rolls and independent hit/status/damage resolution with one resource/PP debit. Distinct-vs-repeat selections must follow source. Do not reuse same-target multi-hit as a substitute. Swift requires states' untargetability exceptions; defer it until integrated. Psycho Shift also requires status selection/consent. Preserve old targetId input behavior and test authorization.

## Assigned IDs

- dual-chop
- fire-blast
- gear-grind
- hyperspace-fury
- origin-pulse
- precipice-blades
- psycho-shift
- swift
- twineedle
- zing-zap

Write your report to docs/implementation/parallel-workers/report-targets.md. Include exact completed/pending IDs, shared contract names/paths, dependency blockers, tests and commit hashes. No merge to main.
