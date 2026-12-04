# Worker: Persistent zones and recurring effects

Branch: feat/move-zones

Current shared baseline: **520/673 executable, 153 pending** after first-wave integration. Read WORKER-RULES.md, AGENTS.md, ../Normalized-Pending-Moves.md and your report-zones.md before editing. The report is historical, not the current coverage audit. Exclusive pending IDs: 11. Completed in first wave: defog, diamond-storm, hail, magma-storm, sandstorm.

First candidates: sludge-bomb, electric-terrain, grassy-terrain, misty-terrain, psychic-terrain, rototiller.

Persistent zones now use the merged effective type helper. Reuse shared grounding and effective typing for terrain and recurring effects. Extend zone geometry, item suppression and terrain hooks in your scope; do not duplicate grounding/type state. Check UI/AI/persistence paths, and verify shared save remapping before Wonder Room. A zone must not silently replace or clear unrelated concentration.

## Exclusive remaining IDs

- electric-terrain
- grassy-terrain
- gravity
- ion-deluge
- magic-room
- misty-terrain
- psychic-terrain
- rototiller
- sludge-bomb
- smokescreen
- wonder-room

Write subsequent milestones to report-zones.md. Missing shared infrastructure within your assigned scope is the task, not a reason to stop. Work in independently verified, locally committed functional milestones. Defer only moves with a genuine unresolved dependency or source conflict. Do not merge or push.
