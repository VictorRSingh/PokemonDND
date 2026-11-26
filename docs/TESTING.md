# Testing and acceptance

Run commands from the repository root using the installed lockfile dependencies. The automated engine and phase checks use local fixtures and need no database or Discord setup. See [project state](PROJECT_STATE.md) for recorded results.

## TypeScript and automated checks

```powershell
git status
npx tsc --noEmit
git diff --check
node scripts/test-engine.mjs
node scripts/test-engine.mjs --core-only
node scripts/test-engine.mjs public/data
```

The default runner executes 14 validators. The individual commands below reproduce its defaults, including strict data checks. The raw dataset audit is independent.

```powershell
node scripts/validate-engine-random.mjs
node scripts/validate-engine-dice.mjs
node scripts/validate-engine-d20.mjs
node scripts/validate-engine-rules.mjs
node scripts/validate-engine-ability-scores.mjs
node scripts/validate-engine-stats.mjs
node scripts/validate-engine-encounter.mjs
node scripts/validate-normalized-pokemon.mjs public/data --strict
node scripts/validate-normalized-moves.mjs public/data --strict
node scripts/validate-normalized-abilities-natures.mjs public/data --strict
node scripts/validate-game-references.mjs public/data --strict
node scripts/validate-game-registry.mjs public/data --strict
node scripts/validate-engine-battle.mjs public/data
node scripts/validate-engine-environment.mjs public/data
node scripts/audit-game-data.mjs public/data --strict
```

```powershell
node scripts/test-phase-7a.cjs
node scripts/test-phase-7b.cjs
node scripts/test-phase-7b-completion.cjs
node scripts/test-phase-7c2.cjs
node scripts/test-phase-7d.cjs
node scripts/test-phase-7e-a.cjs
node scripts/test-phase-7e-a1.cjs
node scripts/test-phase-7e-a2.cjs
```

The Phase 7 runners transpile TypeScript in memory and cover lifecycle, combat commands, dice/preferences, authoritative history, and multiplayer policy. The separate standalone assertions can be invoked as follows. The Phase 7a standalone file needs a CommonJS TypeScript loader because its source imports are extensionless. The other standalone files take compiled paths.

```powershell
node -e "const ts=require('typescript'),fs=require('node:fs');require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);require('./tests/phase-7a.test.cjs')"
$engineOut = Join-Path ([IO.Path]::GetTempPath()) ("pokemondnd-engine-" + [guid]::NewGuid())
npx tsc --strict --skipLibCheck --target es2020 --module commonjs --outDir $engineOut src/engine/core/combat-ai.ts src/engine/core/encounter-history.ts
# Continue only if compilation succeeds.
node tests/combat-ai.test.cjs (Join-Path $engineOut 'core')
node tests/encounter-history.test.cjs (Join-Path $engineOut 'core/encounter-history.js')
```

There is no package-level test command. `npm run lint` and `npm run build` are separate checks. Record the command, commit and working-tree state, exit code and any limitations.

## Local integration environment

Use a dedicated local PostgreSQL database, the repository's `docker-compose.dev.yml` if appropriate, and a development Discord OAuth app. Configure `DATABASE_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `DISCORD_CLIENT_ID`, and `DISCORD_CLIENT_SECRET` in local environment configuration. Match `NEXTAUTH_URL` to the dev server origin (typically `http://localhost:3000`) and register the Discord redirect URI `http://localhost:3000/api/auth/callback/discord` for that origin. Keep credentials local. Start the app with `npm run dev` once the database is ready.

### Database migration verification

Use approval and a disposable database before applying SQL. Verify a clean provision and an upgrade with representative existing rows. The Drizzle journal covers 0000–0002. The phase SQL follows in order `phase-6.5.9.sql`, `phase-7a.sql`, `phase-7b.sql`, `phase-7d.sql`, `phase-7e-a.sql`. The root schema dump predates the latest encounter schema. Check the intended target and journal before any apply. Document manual phase application if the test database uses it.

Read-only inspection with a PostgreSQL client can use these queries after connecting to the designated database.

```sql
SELECT current_database(), current_schema();
SELECT table_schema, table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name LIKE 'campaign_%'
ORDER BY table_name, ordinal_position;
SELECT tablename, indexname, indexdef FROM pg_indexes
WHERE schemaname = 'public' AND tablename LIKE 'campaign_%';
```

Confirm snapshots, events, event details, history source, lobby JSONB, constraints and encounter/version uniqueness against the Drizzle models. Run authenticated create, reload, pause/resume and finish checks. Verify a stale write is rejected and completion leaves exactly one authoritative history row with the expected event evidence. Verify upgrade fixtures preserve existing rows.

### Discord and multiplayer verification

Use two independent browser profiles and two Discord accounts. Verify a signed-out protected page redirects, protected APIs return 401, sign-in returns to the intended page, refresh preserves the session, and sign-out removes access. Verify another account cannot read personal records or access a campaign it has not joined. Match origins when testing writes.

### Phase 7E A.2 manual acceptance

- [ ] Create a new multiplayer campaign and encounter. Join with the second account via invite and import a trainer with multiple Pokémon for each player. Use unrestricted import for this fixture.
- [ ] Verify that each player sees their own selectable roster and both see shared trainer/sprite/HP rows. Add an active Pokémon and a reserve, promote/demote, and remove a selection. At the active limit, demote first. Reopen the modal and reload both browsers to verify saved state.
- [ ] Ready each player with an active Pokémon. Edit a ready player's team and confirm that player's readiness clears, the other player's state persists, and start is blocked until the requirement is met again.
- [ ] As manager add/remove generated enemies, open the battlefield drawer, change map settings and verify both views update. Check that an ordinary player cannot perform those writes. Confirm start is gated on the required opposing team and ready players.
- [ ] Start and confirm individual initiative, authorized actor selection, reserve filtering and action rejection for an unowned actor. In human mode exercise the explicit manager override. In automated mode check manager-triggered enemy AI and ownership restrictions.
- [ ] Resolve a turn with dice and observe polling, remote playback and resulting state in the other profile. Record lag or batched playback. Refresh and reopen the encounter, verify state and history, and check a stale-version conflict with two clients.
- [ ] Record what happens if a player closes the tab, leaves or loses trainer access. Track unresolved recovery separately. Verify responsive layout, keyboard-accessible controls and modal dismissal in the agreed browser matrix.

Record evidence per item with environment and result. Browser, Discord and database acceptance require a live local integration environment.
