# Worker: Persistent zones, area effects and stat modifiers

Branch: feat/move-zones | 14 exclusive pending moves | shared baseline 595/673.

Read WORKER-RULES.md and AGENTS.md. Current ownership: bulk-assignments.json. Begin implementation, not another plan. Local commits permitted. Continue from one tested family to the next without stopping for routine approval.

Own the persistent-zone lifecycle, periodic triggers, stat-change classification/copy/transfer/inversion and decoy interception (targets owns generic reaction offers). Use integrated effective typing and grounding; no second state store. Implement whole terrain families using existing zone patterns, including precise grounded checks and optional effects only if complete. Wonder Room must remap all relevant saves; avoid partial registrations. Share stat transfer contract with types for Spectral Thief and states for Baton Pass. Handle source conflicts explicitly. Compile direct/area moves in bulk only after full behavior fits existing rules.

Starter priority: smokescreen.

## Family batches

### Existing zone/recurring-effect extensions

- smokescreen

### Shared zones and save rules

- magic-room
- ion-deluge
- wonder-room

### Stat effect reuse

- topsy-turvy
- psych-up
- heart-swap

### Linked ticking / decoy mechanics

- substitute (source review required)
- double-team

### Direct plus area and source-sensitive attacks

- dragon-hammer (source review required)
- dragon-ascent (source review required)
- nightmare (source review required)
- signal-beam (source review required)
- roar-of-time (source review required)

Use focused gate: node scripts/check-worker-batch.cjs zones tests/move-<family>.test.cjs

At checkpoint/end update report-zones.md with IDs, exact tests, commit and dependency contracts. Finish gate: node scripts/check-worker-batch.cjs zones --finish tests/move-<family>.test.cjs

Integrated wave 2: 6 of the previous assigned IDs are now executable in the shared baseline. Treat prior reports as historical. Reuse all integrated contracts; current ownership and remaining family order are in bulk-assignments.json. Start from current pending IDs, not previously completed examples.

Coordinator continuation: 0 of the previous assigned IDs are now executable in the shared baseline. Treat prior reports as historical. Reuse all integrated contracts; current ownership and remaining family order are in bulk-assignments.json. Start from current pending IDs, not previously completed examples.

Coordinator continuation 2: 1 assigned IDs implemented; use the live assignment, not historical examples.

Coordinator continuation 3: 0 assigned IDs implemented; reuse phase-state.ts and existing move-charge, targeting, landing and ordered-projectile contracts. Use the live assignment, not historical examples.

Coordinator continuation 4: 5 assigned IDs implemented; reuse effectiveAttackScores, gravity-field, tickLeechSeed and non-concentration delayed charge contracts. Use the live assignment, not historical examples.

Coordinator continuation 5: 0 assigned IDs implemented; reuse berry-types.ts, withHeldItem and dynamic typing. General berry activation effects still require implementation. Use the live assignment, not historical examples.
