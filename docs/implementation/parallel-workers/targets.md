# Worker: Target selection and reaction windows

Branch: feat/move-targets | 22 exclusive pending moves | shared baseline 595/673.

Read WORKER-RULES.md and AGENTS.md. Current ownership: bulk-assignments.json. Begin implementation, not another plan. Local commits permitted. Continue from one tested family to the next without stopping for routine approval.

Fix mandatory targetIds validation, deterministic AI selections and repeated-target faint handling for the existing eight moves before adding new multi-target moves. Own reaction windows and ordered offer/decline/resolve/replay, not general turn scheduler or effective typing. Add one window per family and register every compatible reaction in a batch, using compiled/reviewed reaction rules where possible. For entry/exit use states' switch contract; for Me First use charge's nested move dispatch; for Swift use states' untargetable contract. Do not block independent families on those dependencies.

Starter priority: helping-hand.

## Family batches

### Complete multi-target correctness and simple reactions


### Hit/damage/healing/status windows

- captivate
- mirror-coat (source review required)
- revenge (source review required)
- heal-block
- magic-coat
- powder

### Support and action reactions

- hold-hands
- strength-sap
- snatch
- wide-guard
- helping-hand
- round

### Target selection and reaction movement

- psycho-shift
- retaliate

### Switch-entry and switch-exit windows

- block
- pursuit
- spikes (source review required)
- stealth-rock
- sticky-web
- toxic-spikes

### Nested execution / permanent move change

- me-first
- sketch

Use focused gate: node scripts/check-worker-batch.cjs targets tests/move-<family>.test.cjs

At checkpoint/end update report-targets.md with IDs, exact tests, commit and dependency contracts. Finish gate: node scripts/check-worker-batch.cjs targets --finish tests/move-<family>.test.cjs

Integrated wave 2: 8 of the previous assigned IDs are now executable in the shared baseline. Treat prior reports as historical. Reuse all integrated contracts; current ownership and remaining family order are in bulk-assignments.json. Start from current pending IDs, not previously completed examples.

Coordinator continuation: 2 of the previous assigned IDs are now executable in the shared baseline. Treat prior reports as historical. Reuse all integrated contracts; current ownership and remaining family order are in bulk-assignments.json. Start from current pending IDs, not previously completed examples.

Coordinator continuation 2: 0 assigned IDs implemented; use the live assignment, not historical examples.

Coordinator continuation 3: 1 assigned IDs implemented; reuse phase-state.ts and existing move-charge, targeting, landing and ordered-projectile contracts. Use the live assignment, not historical examples.

Coordinator continuation 4: 0 assigned IDs implemented; reuse effectiveAttackScores, gravity-field, tickLeechSeed and non-concentration delayed charge contracts. Use the live assignment, not historical examples.

Coordinator continuation 5: 1 assigned IDs implemented; reuse berry-types.ts, withHeldItem and dynamic typing. General berry activation effects still require implementation. Use the live assignment, not historical examples.
