# Working in Pokémon DnD

Use the local checkout as the source of truth, including any existing working-tree changes. Start with `git status`. See [project state](docs/PROJECT_STATE.md) for the audit baseline and [architecture](docs/ARCHITECTURE.md) for entry points and data flow.

- This is a Next.js Pages Router app. Put HTTP validation and method handling in `src/pages/api` and authorization and database mutations in `src/services`. Use the shared `gameApi` and campaign permission helpers on protected paths.
- Keep domain rules in `src/engine`. Preserve the local sandbox and server-authoritative encounter paths when changing shared mechanics. Keep encounter state serializable and preserve deterministic dice replay.
- Scope personal records to their user and campaign records to active membership and the applicable role. Preserve campaign-first lock order, optimistic encounter version checks, and transactional state, event, and history writes.
- Check both Drizzle’s journal and the phase SQL under `migrations/` when reviewing database changes. Confirm which migrations are applied to the intended database before making database changes. Preserve existing data and never reset a database without explicit approval.
- From the repo root, run `npx tsc --noEmit`. For rules changes, use `node scripts/test-engine.mjs` and the relevant `scripts/test-phase-*.cjs` entry point. Check the documentation and script before running database-dependent commands.
- Preserve the user's existing work. Feature implementation following this audit requires user approval.

- Use the local Pokémon D&D 5e rules references and record unresolved rulings. Keep campaign HP, XP, inventory and progression isolated from personal records.
- Run `git diff --check` before handoff. Get explicit approval before committing, pushing, deploying or deleting database records.

## Permanent handoff

During Pokémon move implementation, post a brief progress update as soon as the new moves pass their automated tests. For each move, report its name, implemented mechanic, and test result. Consolidate moves verified together and include the updated total out of 673, remaining move count, and completion percentage. Continue development immediately without waiting for acknowledgment.

Read [project state](docs/PROJECT_STATE.md), [architecture](docs/ARCHITECTURE.md), [decisions](docs/DECISIONS.md), [testing](docs/TESTING.md), [changelog](docs/CHANGELOG.md), [game rules](docs/GAME_RULES.md), and [roadmap](docs/ROADMAP.md) as relevant to the assignment.

For implementation, read the relevant docs and inspect the current code first. Preserve existing functionality and implement the approved scope. Run relevant tests, update the docs, report actual results, and include a manual acceptance checklist. Wait for approval before starting another milestone.
