# Worker: Multi-target selection

Branch: feat/move-targets

Current shared baseline: **520/673 executable, 153 pending** after first-wave integration. Read WORKER-RULES.md, AGENTS.md, ../Normalized-Pending-Moves.md and your report-targets.md before editing. The report is historical, not the current coverage audit. Exclusive pending IDs: 2. Completed in first wave: dual-chop, fire-blast, gear-grind, hyperspace-fury, origin-pulse, precipice-blades, twineedle, zing-zap.

First candidates: psycho-shift, swift.

The chosen-target resolver is integrated. Before new moves, review authoritative multi-target selection and AI paths: legacy targetId-only requests currently resolve a single hit, and repeated hits on an already-fainted target need a tested policy. Fix these within your scope. Psycho Shift requires condition/source selection and consent. Swift still needs the actual untargetability eligibility contract, not merely Raised.

## Exclusive remaining IDs

- psycho-shift
- swift

Write subsequent milestones to report-targets.md. Missing shared infrastructure within your assigned scope is the task, not a reason to stop. Work in independently verified, locally committed functional milestones. Defer only moves with a genuine unresolved dependency or source conflict. Do not merge or push.
