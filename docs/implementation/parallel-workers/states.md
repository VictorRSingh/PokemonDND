# Worker: Grounding, movement, turn order and switching

Branch: feat/move-states | 15 exclusive pending moves | shared baseline 595/673.

Read WORKER-RULES.md and AGENTS.md. Current ownership: bulk-assignments.json. Begin implementation, not another plan. Local commits permitted. Continue from one tested family to the next without stopping for routine approval.

First deliver actual untargetability/placement API, not another architecture; use shared grounded/raised helpers and make eligibility authoritative across target lists, direct and area paths. Document exact contract and a focused test for charge/targets. Implement Smack Down and Telekinesis as soon as possible, then remaining grounding moves. Own turn-order overrides, switching/forced exit and entry callbacks; targets owns reaction offer windows. Group U-turn/Volt Switch/Parting Shot and Circle Throw/Dragon Tail rather than duplicating logic. Do not introduce a trainer entity. Share typed lethal damage history with reaction worker. Preserve roster authorization and deterministic outcome order.

Starter priority: splash, teleport.

## Family batches

### Grounding and placement

- teleport
- splash (source review required)

### Untargetability contract and exceptions

- spacial-rend (source review required)

### Turn ordering and switch locks

- after-you
- quash
- trick-room (source review required)

### Forced or voluntary switch and movement

- circle-throw
- dragon-tail
- u-turn (source review required)
- volt-switch (source review required)
- parting-shot
- whirlwind

### Owner/roster and faint transitions

- destiny-bond
- baton-pass
- assist (source review required)

Use focused gate: node scripts/check-worker-batch.cjs states tests/move-<family>.test.cjs

At checkpoint/end update report-states.md with IDs, exact tests, commit and dependency contracts. Finish gate: node scripts/check-worker-batch.cjs states --finish tests/move-<family>.test.cjs

Integrated wave 2: 12 of the previous assigned IDs are now executable in the shared baseline. Treat prior reports as historical. Reuse all integrated contracts; current ownership and remaining family order are in bulk-assignments.json. Start from current pending IDs, not previously completed examples.

Coordinator continuation: 3 of the previous assigned IDs are now executable in the shared baseline. Treat prior reports as historical. Reuse all integrated contracts; current ownership and remaining family order are in bulk-assignments.json. Start from current pending IDs, not previously completed examples.

Coordinator continuation 2: 0 assigned IDs implemented; use the live assignment, not historical examples.

Coordinator continuation 3: 2 assigned IDs implemented; reuse phase-state.ts and existing move-charge, targeting, landing and ordered-projectile contracts. Use the live assignment, not historical examples.

Coordinator continuation 4: 0 assigned IDs implemented; reuse effectiveAttackScores, gravity-field, tickLeechSeed and non-concentration delayed charge contracts. Use the live assignment, not historical examples.

Coordinator continuation 5: 0 assigned IDs implemented; reuse berry-types.ts, withHeldItem and dynamic typing. General berry activation effects still require implementation. Use the live assignment, not historical examples.
