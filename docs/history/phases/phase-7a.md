# Phase 7A — persistent encounter foundation

Extract this patch over the project root (back up or commit existing changes first). The schema file is based on the supplied Phase 7 baseline. No dependency changes. Run in PowerShell from the project root:

```powershell
Get-Content migrations/phase-7a.sql -Raw | docker exec -i pokemondnd-db psql -U pokemon -d pokemondnd -v ON_ERROR_STOP=1
if ($LASTEXITCODE -ne 0) { throw 'Migration failed' }
docker exec -it pokemondnd-db psql -U pokemon -d pokemondnd -c '\d campaign_encounters'
docker exec -it pokemondnd-db psql -U pokemon -d pokemondnd -c '\d campaign_encounter_events'
node scripts/test-phase-7a.cjs
npx tsc --noEmit
npm run dev
```

Adjust container/database names if necessary. SQL migration is additive and transactional; do not run drizzle push as a substitute. Drizzle journal is unchanged, following the existing manual SQL migration convention.

## API verification
Sign in and open a campaign. In browser DevTools console, substitute the campaign UUID:

```js
const base='/api/campaigns/REPLACE_UUID/encounters';
const call=async (url,method='GET',body)=>{const r=await fetch(url,{method,headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()}};
const created=await call(base,'POST',{kind:'wild'}); console.log(created);
const url=base+'/'+created.data.id;
console.log(await call(url));
console.log(await call(base));
console.log(await call(url,'PATCH',{action:'terminate',expectedVersion:0}));
console.log(await call(url,'PATCH',{action:'terminate',expectedVersion:0}));
```

Expect 201, 200, 200, 200, 409 respectively. Creation is setup-only; registration/start are Phase 7B. Pause/resume require active/paused states and cannot yet be exercised through public creation alone. GET must omit rngState, and show lifecycle events. Refresh and repeat GET to verify persistence. Test unauthenticated access (401), nonmember access (404), ordinary multiplayer player lifecycle mutation (403), and another campaign's encounter ID (404). Verify existing HUD and history still work. List returns latest 50 encounters. Owner or human/assisted DM manages lifecycle; solo creator also allowed. No client snapshot or seed accepted. Lifecycle events and state are committed atomically with version checks. No roster changes or authoritative history completion yet.

## Verification limits
21 pure lifecycle assertions passed; syntax transpilation passed for five changed TypeScript files. No installed project dependencies or live PostgreSQL were available in the patch environment; full typecheck, migration execution, authenticated HTTP and concurrency integration remain local verification requirements. Existing browser combat remains unchanged and is not yet persistent. No claim of full Phase 7 completion.
