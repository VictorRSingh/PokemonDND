# Phase 7B completion patch
Apply over the locally verified 7A and 7B patches. No SQL migration or new dependencies. Commit first, extract at project root, then run:

```powershell
node scripts/test-phase-7a.cjs
node scripts/test-phase-7b.cjs
node scripts/test-phase-7b-completion.cjs
node scripts/test-engine.mjs
npx tsc --noEmit
npm run dev
```

POST to `/api/campaigns/[id]/encounters/[encounterId]` with `{expectedVersion, command, faces?}`. Existing commands unchanged. New commands:
- register: optional `reserve:true` for a saved roster Pokémon, same trainer as active Pokémon.
- switch: `{action:'switch',actorId,incomingId}`; existing engine enforces round, recall and replacement rules.
- move: optional `reactions:[{actorId,moveId}]`, `decline:true` for remaining opportunity attacks.
- trainer: `{action:'trainer',actorId,targetId,kind:'attack'|'potion'|'help'}`. Existing prototype trainer stats and zero starting potions remain unchanged.
- ruling: `{action:'ruling',actorId,targetId,moveId,amount,reason}`; owner/DM only, spends action and PP. Authenticated actor and command are recorded in event.

Manual mode is captured from campaign rules when creating encounter. For manual encounters POST without faces, then if HTTP 202 returns `pendingDice` (min,max,label,roller) append the physical face to `faces` and retry the identical command and version. Repeat until HTTP 200. Do not replace local battle state on 202. No state transition is committed until all dice are supplied. Manual replay uses the existing scoped dice mechanism with digital engine execution; persisted rules remain manual. AI is not available in manual mode. Do not send faces in automatic/digital mode.

History labels side-1 wins as defeats from side-0 perspective. Existing stored summaries remain unchanged.

Validation: 21 Phase 7A, 18 Phase 7B, 14 advanced assertions, 14 engine suites passed; strict engine compilation passed. Full application typecheck unavailable because npm dependencies were not cached. Live HTTP/database and successful reserve switching, reaction and trainer API scenarios require local testing. HUD unchanged.
