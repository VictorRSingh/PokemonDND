# Worker: Dynamic types, abilities, items and rewards

Branch: feat/move-types | 15 exclusive pending moves | shared baseline 595/673.

Read WORKER-RULES.md and AGENTS.md. Current ownership: bulk-assignments.json. Begin implementation, not another plan. Local commits permitted. Continue from one tested family to the next without stopping for routine approval.

Own effective typing/ability and item effect integration, validated choices, dynamic damage type selection, berry effects and consumption, item ownership and reward modifiers. Implement shared berry classification once, reuse for Bug Bite/Pluck/Incinerate/Belch/Natural Gift, and maintain transactional server authority. No production database edits. Use targets' reaction hook for Electrify and zones' stat transfer contract for Spectral Thief. Verify effective type consumers; do not mutate catalog species. Avoid fabricated weather/plate/drive defaults or loyalty/reward behavior.

Starter priority: none.

## Family batches

### Existing type/ability overrides

- simple-beam
- conversion-2 (source review required)

### Dynamic damage typing

- judgment (source review required)
- techno-blast (source review required)
- burn-up (source review required)
- transform (source review required)

### Item and berry families

- bug-bite
- pluck
- fling
- recycle
- embargo

### Reward and special interactions

- pay-day
- happy-hour (source review required)
- electrify
- spectral-thief (source review required)

Use focused gate: node scripts/check-worker-batch.cjs types tests/move-<family>.test.cjs

At checkpoint/end update report-types.md with IDs, exact tests, commit and dependency contracts. Finish gate: node scripts/check-worker-batch.cjs types --finish tests/move-<family>.test.cjs

Integrated wave 2: 9 of the previous assigned IDs are now executable in the shared baseline. Treat prior reports as historical. Reuse all integrated contracts; current ownership and remaining family order are in bulk-assignments.json. Start from current pending IDs, not previously completed examples.

Coordinator continuation: 0 of the previous assigned IDs are now executable in the shared baseline. Treat prior reports as historical. Reuse all integrated contracts; current ownership and remaining family order are in bulk-assignments.json. Start from current pending IDs, not previously completed examples.

Coordinator continuation 2: 2 assigned IDs implemented; use the live assignment, not historical examples.

Coordinator continuation 3: 0 assigned IDs implemented; reuse phase-state.ts and existing move-charge, targeting, landing and ordered-projectile contracts. Use the live assignment, not historical examples.

Coordinator continuation 4: 0 assigned IDs implemented; reuse effectiveAttackScores, gravity-field, tickLeechSeed and non-concentration delayed charge contracts. Use the live assignment, not historical examples.

Coordinator continuation 5: 4 assigned IDs implemented; reuse berry-types.ts, withHeldItem and dynamic typing. General berry activation effects still require implementation. Use the live assignment, not historical examples.
