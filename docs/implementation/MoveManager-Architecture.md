# MoveManager architecture and extension workflow

## Scope

This is a behavior-preserving refactor of the verified checkpoint `04896c5`. Move automation remains 408 of 673 (60.6%), with 265 pending and 46 individually handbook-verified. No gameplay rules, catalog entries, public API contracts, snapshot schema, database migrations or production state are intentionally changed.

## Execution boundaries

- `src/engine/core/battle.ts`: public compatibility exports, command validation, eligibility/range/cover, resource reservation, target reaction gate, movement and turn orchestration.
- `src/engine/core/moves/MoveManager.ts`: stable lazy registry, move lookup and resolver dispatch. Registered IDs retain their legacy order. Unknown IDs fail closed. A plan must match the validated command.
- `moves/context.ts`: command and resolver context types. The authoritative engine owns the input and RNG.
- `moves/resolve-direct.ts`, `resolve-area.ts`, `resolve-status.ts`, `resolve-support.ts`: family-specific resolution. Existing reaction selection continues through `move-reactions.ts`; reactions are registered but are not normal action dispatches.
- `moves/mechanics.ts` and `moves/mechanics/`: shared primitives and reusable effects, including aiming. Existing damage, status, concentration and reaction helpers remain shared across families.
- `moves/definitions.ts` and the existing compiled move rule files: data-driven definitions for ordinary attacks and effects. Keep generated files generated; use the handbook compiler and reviewed manifests rather than copying these rules to hundreds of identical files.
- `moves/definitions/`: individual modules for bespoke support moves (Lock-On, Mind Reader, Aromatic Mist, Foresight, Odor Sleuth, Miracle Eye, Stockpile, Ingrain, Yawn). Register a new module in `custom-support.ts`, expose its rule in `support-moves.ts`, and add its focused regression. The support resolver handles PP and finalization; custom effects receive already-debited PP and return modified actors/state plus optional save evidence. Do not directly commit a turn or bypass validation.

The manager is shared by the local sandbox and authoritative encounter engine through the existing battle entry points. Keep serialization, deterministic dice replay and pending reaction authorization unchanged. Ordinary moves use data definitions instead of redundant per-move executable files; further bespoke extraction may be done in small verified batches.

## Implementing the next move

1. Read the complete original handbook description and current capability audit.
2. Reuse a compiled rule or existing family resolver whenever possible. If unique, add a focused move module and register it, extending shared mechanics only where necessary.
3. Keep PP, timing, targeting, reactions, saves, RNG and result evidence in the shared engine. Preserve existing public entry points and old saved encounters.
4. Add isolated tests for applicable success/failure, all level tiers, range, PP, duration, and replay. Verify handbook source hashes and regenerate the audits when adding a move.
5. Run the full move and engine regression suite and TypeScript before a local milestone commit.

## Behavioral comparison

The isolated baseline is a Git archive of `04896c5`, with existing dependency files linked for tests only. The comparison script `scripts/capture-move-parity.cjs` records hashes of complete deterministic command responses (including encounter snapshots, dice rolls and event evidence) and move metadata at levels 1, 5, 10 and 17 for seeded, hit and miss policies. It also exercises each registered reaction with selected and declined choices. Run the same script on both checkouts, then:

```powershell
node scripts/capture-move-parity.cjs --compare <before.json> <after.json>
```

The comparison completed with 4,761 matching cases and zero mismatches across all 408 registered move IDs. These fixtures do not prove equivalence for every possible encounter or handbook rule. Existing focused and regression tests provide further coverage. Browser and database-backed acceptance remain outside this checkpoint. No production data or credentials were used.

## Manual acceptance

In a local disposable sandbox, use a direct attack, an area attack, a status move, a healing move and a custom support move; compare PP, dice, targeting and event evidence. Confirm the reaction prompt, select and decline paths, and that unknown moves cannot execute as supported moves. Reopen a disposable saved encounter and confirm existing state and pending dice/reaction replay. Do not use production data or deploy to perform acceptance.

Regression checkpoint: 42/42 move checks, 14/14 engine suites, V2 combat, 21 lifecycle assertions, TypeScript and Git whitespace validation passed.
