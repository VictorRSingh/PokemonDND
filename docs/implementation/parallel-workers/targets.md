# Worker: Target selection and reaction windows

Branch: feat/move-targets | 34 exclusive pending moves | shared baseline 520/673.

Read WORKER-RULES.md and AGENTS.md. Current ownership: bulk-assignments.json. Begin implementation, not another plan. Local commits permitted. Continue from one tested family to the next without stopping for routine approval.

Fix mandatory targetIds validation, deterministic AI selections and repeated-target faint handling for the existing eight moves before adding new multi-target moves. Own reaction windows and ordered offer/decline/resolve/replay, not general turn scheduler or effective typing. Add one window per family and register every compatible reaction in a batch, using compiled/reviewed reaction rules where possible. For entry/exit use states' switch contract; for Me First use charge's nested move dispatch; for Swift use states' untargetable contract. Do not block independent families on those dependencies.

Starter priority: encore, helping-hand.

## Family batches

### Complete multi-target correctness and simple reactions

- counter
- struggle-bug
- spore
- stun-spore
- crafty-shield
- sucker-punch

### Hit/damage/healing/status windows

- attract
- captivate
- mirror-coat (source review required)
- revenge (source review required)
- metal-burst
- heal-block
- magic-coat
- grudge
- powder

### Support and action reactions

- hold-hands
- strength-sap
- snatch
- encore (source review required)
- wide-guard
- helping-hand
- round
- super-fang (source review required)

### Target selection and reaction movement

- psycho-shift
- swift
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
