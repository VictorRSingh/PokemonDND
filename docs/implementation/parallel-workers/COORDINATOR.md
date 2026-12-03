# Parallel worker integration

Gameplay base: 9dbcfba (496/673 executable; 177 pending). Five separate worktrees and branches share the normalized spec and setup baseline. Assigned: 84 unique IDs. Other 93 pending IDs remain for a later wave. See assignments.json for exact ownership and unassigned IDs. Scope groups are overlapping in mechanics but never in move ownership.

## Integration sequence

1. Stop the five Codex sessions or confirm each has finished its assigned checkpoint. Inspect each worktree status, report and local commit range. Do not merge uncommitted work or remove worktrees. Main remains coordinator-only.
2. Create a disposable integration branch/worktree from the common setup commit. Suggested merge order: targets, types, states, charge, zones. Use actual dependency reports to adjust. Merge one branch at a time, manually reconcile shared types, command validation, resolver hooks and imports. Git worktrees isolate edits, not semantic merge conflicts. Never take one side wholesale for a shared reviewed manifest or verified ledger; union disjoint reviewed IDs/checks and review overlapping changes. Regenerate compiled files and capability/automation audits from the merged source, not from conflicting generated outputs.
3. Check assigned IDs are unique and every newly enabled ID belongs to an authorized worker. Reconcile exact remaining backlog with the live capability audit and rebuild pending-move Markdown. Update handoff and roadmap with integrated totals, source decisions and limitations. Keep original normalized snapshot (the inspector filters live pending IDs).
4. Revisit cross-worker dependencies (untargetability/charge release, terrain grounding, type-aware immunities, Swift and other multi-target interactions). Test integrated state combinations; never mark a dependency-deferred move supported until complete.
5. Run all gates from WORKER-RULES.md plus merged parity using baseline-parity.json and compare-expanded-move-parity.cjs. Preserve prior registry order and deterministic behavior. Browser/database acceptance remains separate. Require a clean tested integration branch before advancing main; no push or deployment. Do not delete worktrees or branches without owner approval.

The launcher opens interactive Codex windows from the exact worktrees. It does not bypass sandbox or usage limits; account usage is shared. Select Luna in each session if available. No dependency installation is needed; independent copies of the current dependency tree are supplied. Keep worker branches and the coordinator main separate until integration.
