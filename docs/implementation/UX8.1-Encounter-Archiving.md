# UX.8.1 — Encounter Archiving and Restoration

## Objective and baseline
Implement the approved history-preserving archive migration and encounter restoration on `feat/core-rules-engine`, using the current UX.8 working tree and last UX.7 commit as the baseline. UX.8B currently disables removal because deleting encounters cascades into events and destroys snapshots required for detailed results. Resolve that blocker without hard deletion. Read AGENTS.md, existing schema/migrations, persistent-encounters.ts, encounter API handlers, GM center, Battle page, headquarters, Adventure Journal, tests and project documentation before editing. Use docs/design/UX8-GM-Interface.html as the established visual reference, extending it with the approved archive design. Preserve unrelated working-tree changes. Execute implementation, not just planning.

## Non-negotiable requirements
- Preserve existing rules, combat HUD, preparation editor, target retention, readiness, exact encounter routing, campaign isolation, DM modes and role restrictions.
- Never hard-delete encounters, events, snapshots, participants or progression records as part of archive/restore.
- Never replay finalization, XP, rewards, healing, HP/PP changes or other gameplay effects when archiving or restoring.
- The archive migration is explicitly approved; unrelated schema changes are not. Do not reset or seed the user's database, deploy, stage, commit or push.

## UX.8.1A — Migration
Inspect actual table names, identifier types, ownership relationships, migration conventions and database access policies. Add nullable `archived_at` (timestamptz) and `archived_by` (matching existing user ID type) to the persistent encounter table. Existing rows must remain unarchived without rewriting snapshots. Use an appropriate actor reference consistent with existing account deletion policy; never cascade encounter deletion from the actor reference. Add an index for campaign-scoped unarchived listings if justified by actual query patterns. Keep archive metadata independent of lifecycle status. Follow existing migration tooling; provide exact apply and verification commands and a rollback strategy that warns of lost archive metadata if columns are dropped. Test migration on a disposable database if available; do not silently apply to a shared/live database. Report any schema incompatibility before expanding migration scope.

## UX.8.1B — Authorized archive and restore
Implement server-side operations using the exact encounter ID and authenticated identity. Require existing campaign access and verified encounter creator ownership, plus applicable existing permissions. Do not grant blanket removal of other creators' encounters to campaign owners or GMs. Never trust client-provided actor, ownership, campaign or status. Legacy encounters without provable ownership must remain protected. Reuse existing API conventions and error handling; return authoritative updated state.

| Lifecycle | Archive | Restore |
| --- | --- | --- |
| Preparing | Allowed for authorized owner | Allowed if archived and still authorized |
| Completed | Allowed for authorized owner | Allowed if archived and still authorized |
| Cancelled | Allowed for authorized owner | Allowed if archived and still authorized |
| Active/in progress | Blocked | Not applicable |
| Paused | Blocked | Not applicable |
| Finalizing | Blocked | Not applicable |
| Unknown/unsupported | Fail closed | Fail closed |

Map these conceptual states to actual engine states; do not invent lifecycle values. Archive sets timestamp and actor atomically; restore clears both. Preserve original lifecycle and all encounter data. Make repeated same-state requests safe and idempotent after authorization. Use transaction/locking or conditional versioned writes consistent with existing persistence to prevent races with start, resume, finalization and other mutations. A concurrent start/archive must not result in an archived active encounter. Reject stale/conflicting requests with actionable feedback. Ensure direct API calls cannot bypass restrictions. Use existing CSRF/session protections where applicable.

## UX.8.1C — Visibility and lifecycle integration
Audit all encounter queries and consumers, not just the GM page. Default operational lists (HQ, Battle, preparation selectors, GM overview, bestiary destinations, resumable encounters and readiness counts) exclude archived rows. Archive listings are campaign-scoped and authorized. Preserve completed encounter access through Adventure Journal and detailed historical results, including direct authorized result links. Archived preparing/cancelled encounters must not appear as joinable or resumable; direct operational URLs must show an archived state or safe return navigation. Block archived encounter gameplay writes server-side, including join, readiness, setup, start, resume, enemy edits and combat commands. Read-only historical access remains subject to existing permissions. Audit background AI scheduling and active/paused encounter checks so archive state cannot enable invalid gameplay or block legitimate campaign settings. Do not change encounter identity or select a fallback encounter silently.

## UX.8.1D — Archive management interface
Extend the existing GM Encounters section and relevant Battle management surfaces with Encounters and Archived views, counts based on authorized server data, and clear creator ownership indicators. Maintain navy/gold design, existing scenery and responsive layout. For owned preparing/cancelled encounters label the action Remove encounter; for completed encounters label Archive encounter. Both perform the same non-destructive archive operation. Explain that history is retained in the confirmation dialog. Active/paused/finalizing actions are disabled with a specific reason; non-owned encounters have no actionable archive/restore control. Archived rows show original status, name, archive date where available, and Restore encounter for eligible owners. Completed rows retain View results. Restore requires no gameplay reset; use confirmation if consistent with existing UI. Provide empty, loading, pending, error and success states; prevent duplicate submissions, restore focus, support keyboard/Escape and accessible labels. Use authoritative responses rather than pretending a failed mutation succeeded. Keep mobile controls compact and prevent overflow. No permanent-delete button.

## UX.8.1E — Synchronization and integrity
Integrate with existing polling/versioning and cache invalidation. Refresh counts, selectors and lists after archive/restore; stale responses must not resurrect archived rows or hide restored rows. If another client archives a preparation currently open, stop mutation controls and show a clear archived notice with safe navigation. Do not discard local data from unrelated encounters. Validate that snapshots, event counts/content, progression and reward records and roster HP/PP/XP remain identical before and after archive/restore. Completed result rendering and journal access must continue to work. Verify restore of preparing encounters preserves readiness, teams and map without automatically starting; normal readiness and authorization checks still apply. Respect current campaign membership and visibility on every read/write.

## UX.8.1F — Testing and documentation
Add targeted tests using existing test conventions:
- Migration preserves existing encounters and history; new rows default to unarchived.
- Owner archives/restores preparing, completed and cancelled encounters; repeat operations are safe.
- Reject active, paused, finalizing, unknown-state, non-owner, unauthenticated, cross-campaign and ownership-unknown operations; reject forged actor/status and direct endpoint bypass.
- Concurrent archive/start and stale-version requests cannot produce invalid state; archive/restore polling updates both clients.
- Archived encounters excluded from operational lists, counts and selectors; direct gameplay mutations rejected; completed historical results and journal preserved.
- Compare snapshots, events, HP/PP/XP, progression and rewards before/after; no duplicate finalization or reward grants.
- Restore preserves ID, lifecycle, setup and history; restored preparation uses normal start checks.
- Browser fixtures cover archive/restore, confirmation cancel, pending/error states, ownership, disabled states, empty archive list, focus and keyboard behavior.

Run `npx tsc --noEmit`, `git diff --check`, targeted archive and encounter-management tests, HQ, GM center, collection, preparation/editor, HUD, results/history, target retention and AI regressions, all eight Phase 7 runners and all 14 engine/normalized-data suites using repository commands. Verify browser widths 1920, 1440, 1024, 768, 390 and 360 px and desktop heights 768, 900 and 1080 px. Where authenticated database and two-profile Discord sessions are available, verify real writes, cross-user denial, synchronization, restored visibility and unchanged history. Distinguish fixture tests from live tests; report skipped tests and the existing strict raw-data audit separately. Do not claim live verification without executing it.

Update ARCHITECTURE.md, DECISIONS.md, CHANGELOG.md, PROJECT_STATE.md, ROADMAP.md, UX_ROADMAP.md and TESTING.md as appropriate. Document archive semantics, migration commands, permission matrix and manual acceptance steps. Keep Phase 7E A.2 paused and UX.9 pending until UX.8 acceptance.

## Delivery report
Provide changed files, exact migration path and commands, schema decisions, authorization and race protections, tests and actual outcomes, screenshots where available, and remaining blockers. Include a manual checklist for owner/non-owner, preparing/completed/cancelled, active denial, archive/restore, journal/results integrity and two-profile synchronization. Report whether the migration was tested/applied and to which environment. Do not mark UX.8 accepted until the user verifies the authenticated workflow. Leave changes unstaged and uncommitted for review.
