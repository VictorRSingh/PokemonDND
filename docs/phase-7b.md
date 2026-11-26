# Phase 7B — server combat API (initial package)
Apply after Phase 7A. Back up or commit your project, extract into project root, then run:

```powershell
Get-Content migrations/phase-7b.sql -Raw | docker exec -i pokemondnd-db psql -U pokemon -d pokemondnd -v ON_ERROR_STOP=1
node scripts/test-phase-7b.cjs
node scripts/test-phase-7a.cjs
npx tsc --noEmit
npm run dev
```

In the browser console on a campaign page, authenticated as owner or DM:
```js
var base = `/api/campaigns/${location.pathname.split('/')[2]}/encounters`;
var response = await fetch(base,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'wild'})});
var battle = await response.json(); console.log(response.status,battle);
var url = `${base}/${battle.id}`;
var send = async command => {const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expectedVersion:battle.version,command})});const data=await res.json();console.log(res.status,data);if(res.ok)battle=data;return data;};
await send({action:'register',side:0,selection:{kind:'species',speciesId:'charmander'}});
await send({action:'register',side:1,selection:{kind:'species',speciesId:'bulbasaur'}});
await send({action:'start'});
var actor = battle.state.initiative[battle.state.turn.slotIndex].combatantIds[0];
var target = battle.state.combatants.find(c=>c.id!==actor);
var move = battle.state.combatants.find(c=>c.id===actor).pokemon.learnedMoves[0].moveId;
await send({action:'attack',actorId:actor,targetId:target.id,moveId:move});
```
If still active, end turn using `{action:'end-turn',actorId:actor}`. On side-1's turn in an automated campaign use `{action:'ai',actorId:currentActor}`; each call executes one AI decision. GET the detail URL to retrieve the state and event details. Repeat a successful POST with its original version to verify 409. Check `JSON.stringify(battle).includes('"rngState"')` is false. For saved Pokémon use selection `{kind:'roster',pokemonId:'<campaign Pokemon UUID>'}`. Register and start only in setup. Versions may jump by more than one for a compound engine operation.

Scope: owner/DM managed encounters (same permission as 7A); no per-player authorization yet. Automatic/digital rolls only; manual rules explicitly rejected. Existing HUD remains local. Walking routes, attacks, end turn, dash, dodge, disengage and single AI decisions supported. Opportunity reactions requiring choices, switching, trainer attacks, manual rulings, environment editing and full AI coordination are not exposed yet. No roster writeback. Difficulty uses current campaign settings; custom maps to normal. Event details store commands, messages and generated dice, not RNG snapshots. Existing 7A lifecycle API remains unchanged. Live database, HTTP, concurrency and full app compilation need local verification. Existing engine strict type errors remain.
