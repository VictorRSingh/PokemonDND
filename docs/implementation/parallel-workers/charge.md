# Worker: Charge, move history and copying

Branch: feat/move-charge | 12 exclusive pending moves | shared baseline 595/673.

Read WORKER-RULES.md and AGENTS.md. Current ownership: bulk-assignments.json. Begin implementation, not another plan. Local commits permitted. Continue from one tested family to the next without stopping for routine approval.

Own charge lifecycle and move-use history, validated move-slot choices, safe nested execution and delayed heal/damage. Complete simple ordinary charges and history-dependent moves in bulk, using exact reviewed compiler rules or narrow typed functions. Do not build a duplicate untargetability contract; states owns it. Do not build a new reaction dispatcher: targets owns reaction windows. For Shell Trap and copied reactions, leave the blocked hook until integrated, move to another family. Fix direct charged AI selection and PP-zero release paths. Coordinate history API with others, preserving current deterministic history.

Starter priority: none.

## Family batches

### Charge releases and delayed effects

- future-sight
- outrage (source review required)
- swords-dance (source review required)
- shell-trap

### Move history and restrictions


### Nested execution and move choices

- sleep-talk
- copycat (source review required)
- mirror-move (source review required)
- mimic
- instruct
- nature-power
- metronome

### Untargetable charge releases (requires states contract)

- sky-drop

Use focused gate: node scripts/check-worker-batch.cjs charge tests/move-<family>.test.cjs

At checkpoint/end update report-charge.md with IDs, exact tests, commit and dependency contracts. Finish gate: node scripts/check-worker-batch.cjs charge --finish tests/move-<family>.test.cjs

Integrated wave 2: 11 of the previous assigned IDs are now executable in the shared baseline. Treat prior reports as historical. Reuse all integrated contracts; current ownership and remaining family order are in bulk-assignments.json. Start from current pending IDs, not previously completed examples.

Coordinator continuation: 0 of the previous assigned IDs are now executable in the shared baseline. Treat prior reports as historical. Reuse all integrated contracts; current ownership and remaining family order are in bulk-assignments.json. Start from current pending IDs, not previously completed examples.

Coordinator continuation 2: 1 assigned IDs implemented; use the live assignment, not historical examples.

Coordinator continuation 3: 6 assigned IDs implemented; reuse phase-state.ts and existing move-charge, targeting, landing and ordered-projectile contracts. Use the live assignment, not historical examples.

Coordinator continuation 4: 1 assigned IDs implemented; reuse effectiveAttackScores, gravity-field, tickLeechSeed and non-concentration delayed charge contracts. Use the live assignment, not historical examples.

Coordinator continuation 5: 0 assigned IDs implemented; reuse berry-types.ts, withHeldItem and dynamic typing. General berry activation effects still require implementation. Use the live assignment, not historical examples.
