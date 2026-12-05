# DM World Quest Studio capabilities

## Implemented contract

Campaign owners and active DMs publish immutable adventure revisions through the existing definition endpoint. Non-manager publication is denied by the same campaign authorization gate. Existing campaign revision checks, command receipts, event history, campaign-first locking, and transaction boundaries remain in force.

Definitions support reusable dialogue lines (`speaker` and `text`) on a choice or skill action. Choice and skill branches, plus story/wild encounter triggers, can require one or more completed objective keys. Requirements are checked in the player projection and again by the command service. Locked actions cannot be invoked directly. Objective definitions can depend on other objectives; cycles, self-dependencies, duplicate dependencies, and unknown keys are rejected. A dependent objective cannot transition to completed until all prerequisites are complete.

Progress remains per run in `adventure_objective_progress`. Choice actions complete their configured objective, successful checks complete theirs, and a linked encounter victory completes its existing configured objective. Existing event/revision/receipt transactions make retries replay-safe. Players see the objective title, requirement, state, and dialogue attached to available actions; no DM-only authoring fields are added to read responses.

Branching conditions intentionally use only the documented objective-completion state. Dialogue is authored data, not executable content. This scope does not add branching on arbitrary dice, inventory, rewards, or hidden variables. Rewards continue to follow the existing validated rules paths.

## Migration and verification

Apply `migrations/rf3d-quest-authoring.sql` after the RF.3 adventure foundation. It is additive and defaults existing objectives to no dependencies. Drizzle schema reflects the column; the generated journal remains the base-schema history and does not contain phase SQL.

Focused checks: `node tests/adventure-quest.test.cjs`, `node tests/rf3b-adventure-migration.cjs`, `node tests/rf3c-adventure.integration.cjs`, `npx tsc --noEmit --incremental false`, and `git diff --check`. The integration permission assertion verifies an ordinary player cannot publish. The disposable migration runner verifies clean/upgrade schema parity and the new default.
