const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {main}=require('./invitation-dev-login.integration.cjs');
main(async({host,guest,database})=>{
 const {eq}=require('drizzle-orm'),{campaigns,campaignEncounters}=require('../src/db/schema/campaigns.ts');
 const {adventureEntry}=require('../src/lib/rpg-entry.ts');
 const {supportsLiveWorld,initialLiveWorld,projectLiveWorld,liveMarkerCommand}=require('../src/lib/bellwater-live.ts');
 const expect=async(p,status)=>{const r=await p;assert.equal(r.status,status,JSON.stringify(r.data));return r.data};
 const post=(url,body)=>host.request(url,'POST',body);
 const input={requestId:randomUUID(),name:'Story fixture',trainer:'Fixture trainer',starter:'charmander'};
 const {starters}=await expect(host.request('/api/campaigns/story'),200);
 const registry=require('../src/services/game-data.ts').gameData();
 const evolved=new Set(registry.species.flatMap(s=>s.evolutions.map(e=>e.targetSpeciesId)));
 assert(starters.length>3);assert(starters.every(s=>s.rating<=0.5&&!evolved.has(s.id)&&registry.getSpecies(s.id).baseLevel===1));
 for(const id of ['bulbasaur','charmander','squirtle','caterpie'])assert(starters.some(s=>s.id===id),id);
 for(const id of ['venusaur','charmeleon','pikachu','mewtwo']){assert(!starters.some(s=>s.id===id),id);await expect(post('/api/campaigns/story',{...input,starter:id}),400)}
 await expect(post('/api/campaigns/story',{...input,starter:'not-a-pokemon'}),400);
 const alt=await expect(post('/api/campaigns/story',{...input,requestId:randomUUID(),name:'Alternative starter fixture',starter:'caterpie'}),201);
 const altRoster=await expect(host.request('/api/campaigns/'+alt.campaignId+'/character'),200);assert.equal(altRoster.pokemon.length,1);assert.equal(altRoster.pokemon[0].number,10);assert.equal(altRoster.pokemon[0].data.level,1);
 const egg=await expect(post('/api/campaigns/story',{...input,requestId:randomUUID(),name:'Exeggcute fixture',starter:'exeggcute'}),201);
 const eggRoster=await expect(host.request('/api/campaigns/'+egg.campaignId+'/character'),200);assert.equal(eggRoster.pokemon[0].number,102);assert.deepEqual(eggRoster.pokemon[0].data.selected_moves,['Barrage','Hypnosis','Uproar']);
 const eggBase='/api/campaigns/'+egg.campaignId,eggId=eggRoster.pokemon[0].id;
 let eggView=await expect(host.request(eggBase+'/adventure'),200),eggState=initialLiveWorld(eggView,102);
 for(const [x,y,kind] of [[13,9,'choose'],[25,10,'travel'],[17,7,'discover-encounter']]){
  eggState={...eggState,position:{x,y}};const cmd=liveMarkerCommand(eggView,eggState,randomUUID());assert(cmd);assert.equal(cmd.command.kind,kind);
  await expect(post(eggBase+'/adventure/commands',cmd),200);const old=eggView;eggView=await expect(host.request(eggBase+'/adventure'),200);eggState=projectLiveWorld(eggView,eggState,102,old.world.visitId!==eggView.world.visitId);
 }
 const eggPrepared=await expect(post(eggBase+'/adventure/commands',require('../src/lib/bellwater-live.ts').liveEncounterCommand(eggView,randomUUID(),'prepare')),200);
 const eggPath=eggBase+'/encounters/'+eggPrepared.encounterId;let eggSnap=await expect(host.request(eggPath),200);
 const eggCombat=async(command,faces)=>{eggSnap=await expect(post(eggPath,{expectedVersion:eggSnap.version,command,...(faces?{faces}:{})}),200);return eggSnap};
 await eggCombat({action:'register',side:0,selection:{kind:'roster',pokemonId:eggId}});
 await eggCombat({action:'configure',dice:'physical'});await eggCombat({action:'start'},[20,1]);
 assert.equal(eggSnap.state.initiative[eggSnap.state.turn.slotIndex].id,eggId);
 const [eggRow]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,eggSnap.id));
 const eggActor=eggRow.state.combatants.find(a=>a.id===eggId),eggFoe=eggRow.state.combatants.find(a=>a.sideId==='side-1');
 // Disposable fixture only: ensure adjacency; the encounter's normal opponent health remains unchanged.
 await database.update(campaignEncounters).set({state:{...eggRow.state,combatants:eggRow.state.combatants.map(a=>a.id===eggFoe.id?{...a,position:{...eggActor.position,x:eggActor.position.x+5}}:a)}}).where(eq(campaignEncounters.id,eggSnap.id));
 const eggAttack={action:'attack',actorId:eggId,targetId:eggFoe.id,moveId:'barrage'},eggVersion=eggSnap.version;
 await expect(post(eggPath,{expectedVersion:eggVersion,command:eggAttack,faces:[19,3]}),202);
 const unchanged=await expect(host.request(eggPath),200);assert.equal(unchanged.version,eggVersion);
 const result=await eggCombat(eggAttack,[19,3,2,3,4]);
 assert.equal(result.attackBreakdown.multiHit.total,9);assert.equal(result.attackBreakdown.multiHit.strikes.length,3);
 assert.equal(result.state.combatants.find(a=>a.id===eggId).pokemon.learnedMoves.find(m=>m.moveId==='barrage').pp.remaining,9);
 assert.equal(result.state.combatants.find(a=>a.id===eggFoe.id).currentHP,eggFoe.currentHP-9);
 await expect(post(eggPath,{expectedVersion:eggVersion,command:eggAttack,faces:[19,3,2,3,4]}),409);
 const {campaignEncounterEvents}=require('../src/db/schema/campaigns.ts');
 const history=await database.select().from(campaignEncounterEvents).where(eq(campaignEncounterEvents.encounterId,eggSnap.id));
 const event=history.find(e=>e.version===eggSnap.version);assert.deepEqual(event.details.attackBreakdown,result.attackBreakdown);
 assert.equal(history.filter(e=>e.kind==='attack').length,1);
 console.log('Authenticated Exeggcute Barrage PASS: pending dice rollback, one action/PP, event persistence, stale replay denial');
 // Disposable fixture only: restore action and foe HP for recurring-move integration.
 const [afterBarrage]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,eggSnap.id));
 await database.update(campaignEncounters).set({state:{...afterBarrage.state,turn:{...afterBarrage.state.turn,resources:{actionAvailable:true,bonusActionAvailable:true}},combatants:afterBarrage.state.combatants.map(c=>c.id===eggFoe.id?{...c,currentHP:c.maximumHP}:c)}}).where(eq(campaignEncounters.id,eggSnap.id));
 const up={action:'attack',actorId:eggId,targetId:eggId,moveId:'uproar'};
 const castU=await eggCombat(up);
 assert.equal(castU.state.combatants.find(c=>c.id===eggId).pokemon.learnedMoves.find(m=>m.moveId==='uproar').pp.remaining,4);
 assert(castU.state.combatants.find(c=>c.id===eggId).modifiers.some(m=>m.kind==='uproar'));
 const cancelU={action:'end-concentration',actorId:eggId},cancelVersion=eggSnap.version;
 await expect(guest.request(eggPath,'POST',{expectedVersion:cancelVersion,command:cancelU}),404);
 const cancelledU=await eggCombat(cancelU);
 assert(!cancelledU.state.combatants.find(c=>c.id===eggId).modifiers.some(m=>m.kind==='uproar'));
 assert.deepEqual(cancelledU.state.turn.resources,castU.state.turn.resources);
 assert.equal(cancelledU.state.combatants.find(c=>c.id===eggId).pokemon.learnedMoves.find(m=>m.moveId==='uproar').pp.remaining,4);
 assert.equal(cancelledU.rolls.length,0);
 await expect(post(eggPath,{expectedVersion:cancelVersion,command:cancelU}),409);
 assert(!((await expect(host.request(eggPath),200)).state.combatants.find(c=>c.id===eggId).modifiers.some(m=>m.kind==='uproar')));
 // Restore only the fixture action budget to exercise the second cast and recurring effect.
 const [cancelRow]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,eggSnap.id));
 await database.update(campaignEncounters).set({state:{...cancelRow.state,turn:{...cancelRow.state.turn,resources:{actionAvailable:true,bonusActionAvailable:true}}}}).where(eq(campaignEncounters.id,eggSnap.id));
 await eggCombat(up);
 console.log('Authenticated voluntary Uproar cancellation PASS: ownership, no dice/PP/action cost, persistence, stale revision rejected');
 const endU={action:'end-turn',actorId:eggId},uVersion=eggSnap.version;
 await expect(post(eggPath,{expectedVersion:uVersion,command:endU,faces:[]}),202);
 await expect(post(eggPath,{expectedVersion:uVersion,command:endU,faces:[1,2]}),202);
 assert.equal((await expect(host.request(eggPath),200)).version,uVersion);
 const tickU=await eggCombat(endU,[1,2,3]);
 assert(tickU.message.includes('Uproar'));
 assert.equal(tickU.state.combatants.find(c=>c.id===eggFoe.id).currentHP,eggFoe.maximumHP-5-Math.max(Math.floor((eggActor.abilityScores.str-10)/2),Math.floor((eggActor.abilityScores.dex-10)/2)));
 assert.equal(tickU.state.combatants.find(c=>c.id===eggId).pokemon.learnedMoves.find(m=>m.moveId==='uproar').pp.remaining,3);
 await expect(post(eggPath,{expectedVersion:uVersion,command:endU,faces:[1,2,3]}),409);
 const uEvents=await database.select().from(campaignEncounterEvents).where(eq(campaignEncounterEvents.encounterId,eggSnap.id));
 assert.equal(uEvents.find(e=>e.version===tickU.version).details.message,tickU.message);
 console.log('Authenticated Exeggcute Uproar PASS: recurring turn damage, saved dice, one PP, pending rollback and stale replay');
 const healStarter=starters.find(s=>s.id==='hoppip');assert(healStarter);
 const hs=await expect(post('/api/campaigns/story',{...input,requestId:randomUUID(),name:'Healing fixture',starter:healStarter.id}),201);
 const hb='/api/campaigns/'+hs.campaignId,hr=await expect(host.request(hb+'/character'),200),hp=hr.pokemon[0];
 assert(hp.data.selected_moves.includes('Synthesis'));
 let hv=await expect(host.request(hb+'/adventure'),200),hw=initialLiveWorld(hv,healStarter.number);
 for(const [x,y,kind] of [[13,9,'choose'],[25,10,'travel'],[17,7,'discover-encounter']]){
  hw={...hw,position:{x,y}};const cmd=liveMarkerCommand(hv,hw,randomUUID());assert(cmd);assert.equal(cmd.command.kind,kind);
  await expect(post(hb+'/adventure/commands',cmd),200);const old=hv;hv=await expect(host.request(hb+'/adventure'),200);hw=projectLiveWorld(hv,hw,healStarter.number,old.world.visitId!==hv.world.visitId);
 }
 const preparedHeal=await expect(post(hb+'/adventure/commands',require('../src/lib/bellwater-live.ts').liveEncounterCommand(hv,randomUUID(),'prepare')),200);
 const healPath=hb+'/encounters/'+preparedHeal.encounterId;let healSnap=await expect(host.request(healPath),200);
 const hc=async(command,faces)=>{healSnap=await expect(post(healPath,{expectedVersion:healSnap.version,command,...(faces?{faces}:{})}),200);return healSnap};
 await hc({action:'register',side:0,selection:{kind:'roster',pokemonId:hp.id}});
 await hc({action:'configure',dice:'physical'});await hc({action:'start'},[20,1]);
 assert.equal(healSnap.state.initiative[healSnap.state.turn.slotIndex].id,hp.id);
 const [healRow]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,healSnap.id));
 const healer=healRow.state.combatants.find(c=>c.id===hp.id);
 // Fixture-only injury; all actual healing and PP changes use authenticated battle commands.
 await database.update(campaignEncounters).set({state:{...healRow.state,combatants:healRow.state.combatants.map(c=>c.id===hp.id?{...c,currentHP:1}:c)}}).where(eq(campaignEncounters.id,healSnap.id));
 if(process.env.RF3B_WORLD_BROWSER==='true'){
  const route='/campaigns/'+hs.campaignId+'/fixture-world';
  await host.navigate(route);
  await host.waitFor("!!document.querySelector('.world-arena-active .combat-action-primary')");
  for(let i=0;i<12;i++){if(!await host.evaluate("!!document.querySelector('.combat-dice-overlay')"))break;await host.evaluate("Array.from(document.querySelectorAll('.combat-dice-overlay button')).find(b=>b.textContent.trim()==='Continue / skip'&&!b.disabled)?.click()");await new Promise(r=>setTimeout(r,250));}
  await host.waitFor("Array.from(document.querySelectorAll('.combat-action-primary')).some(b=>b.querySelector('strong')?.textContent==='Synthesis'&&!b.disabled)");
  for(const [w,h] of [[1440,900],[390,844]]){
   await host.viewport(w,h);
   const point=await host.evaluate("(()=>{const b=Array.from(document.querySelectorAll('.combat-action-primary')).find(b=>b.querySelector('strong')?.textContent==='Synthesis');b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:b.contains(document.elementFromPoint(x,y))}})()");
   assert(point.hit,'Synthesis card inaccessible '+w+'x'+h);
   await host.mouse('mousePressed',point.x,point.y);await host.mouse('mouseReleased',point.x,point.y);
   await host.waitFor("!!document.querySelector('.combat-targeting select')");
   const selection=await host.evaluate("(()=>{const p=document.querySelector('.combat-targeting'),s=p.querySelector('select');return {id:s.value,choices:Array.from(s.options).map(o=>o.value).filter(Boolean),enabled:Array.from(p.querySelectorAll('button')).some(b=>b.textContent.trim()==='Use move'&&!b.disabled)}})()");
   assert.deepEqual(selection,{id:hp.id,choices:[hp.id],enabled:true});
   await host.evaluate("Array.from(document.querySelectorAll('.combat-targeting button')).find(b=>b.textContent.trim()==='Cancel Targeting').click()");
   console.log('Self-healing target modal PASS '+w+'x'+h);
  }
  await host.navigate('/'); // leave before API-driven command
 }
 const healCommand={action:'attack',actorId:hp.id,targetId:hp.id,moveId:'synthesis'},healVersion=healSnap.version;
 await expect(post(healPath,{expectedVersion:healVersion,command:healCommand,faces:[6]}),202);
 assert.equal((await expect(host.request(healPath),200)).version,healVersion);
 const healed=await hc(healCommand,[6,6]);
 assert(healed.message.includes('restored'));assert.equal(healed.state.combatants.find(c=>c.id===hp.id).currentHP,Math.min(healer.maximumHP,1+12+Math.floor((healer.abilityScores.con-10)/2)));
 assert.equal(healed.state.combatants.find(c=>c.id===hp.id).pokemon.learnedMoves.find(m=>m.moveId==='synthesis').pp.remaining,2);
 assert.equal(healed.state.turn.resources.actionAvailable,false);
 await expect(post(healPath,{expectedVersion:healVersion,command:healCommand,faces:[6,6]}),409);
 const healEvents=await database.select().from(campaignEncounterEvents).where(eq(campaignEncounterEvents.encounterId,healSnap.id));
 const healEvent=healEvents.find(e=>e.version===healSnap.version);assert.equal(healEvent.details.message,healed.message);assert.deepEqual(healEvent.details.rolls,healed.rolls);
 console.log('Authenticated Hoppip Synthesis PASS: self target, two healing dice, PP/action, pending and stale replay, saved event');
 {
 const starter=starters.find(s=>s.id==='staryu');assert(starter);
 const saved=await expect(post('/api/campaigns/story',{...input,requestId:randomUUID(),name:'Defense fixture',starter:starter.id}),201);
 const base='/api/campaigns/'+saved.campaignId,roster=await expect(host.request(base+'/character'),200),p=roster.pokemon[0];
 assert(p.data.selected_moves.includes('Harden'));
 let view=await expect(host.request(base+'/adventure'),200),world=initialLiveWorld(view,starter.number);
 for(const [x,y,kind] of [[13,9,'choose'],[25,10,'travel'],[17,7,'discover-encounter']]){
  world={...world,position:{x,y}};const cmd=liveMarkerCommand(view,world,randomUUID());assert(cmd);assert.equal(cmd.command.kind,kind);
  await expect(post(base+'/adventure/commands',cmd),200);const old=view;view=await expect(host.request(base+'/adventure'),200);world=projectLiveWorld(view,world,starter.number,old.world.visitId!==view.world.visitId);
 }
 const prepared=await expect(post(base+'/adventure/commands',require('../src/lib/bellwater-live.ts').liveEncounterCommand(view,randomUUID(),'prepare')),200);
 const path=base+'/encounters/'+prepared.encounterId;let snap=await expect(host.request(path),200);
 const combat=async(command,faces)=>{snap=await expect(post(path,{expectedVersion:snap.version,command,...(faces?{faces}:{})}),200);return snap};
 await combat({action:'register',side:0,selection:{kind:'roster',pokemonId:p.id}});
 await combat({action:'configure',dice:'physical'});await combat({action:'start'},[20,1]);
 assert.equal(snap.state.initiative[snap.state.turn.slotIndex].id,p.id);
 const [row]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,snap.id));
 const owner=row.state.combatants.find(c=>c.id===p.id),foe=row.state.combatants.find(c=>c.sideId==='side-1');
 // Fixture-only positioning; combat, dice and persistence go through the real commands.
 await database.update(campaignEncounters).set({state:{...row.state,combatants:row.state.combatants.map(c=>c.id===foe.id?{...c,position:{...owner.position,x:owner.position.x+5}}:c)}}).where(eq(campaignEncounters.id,snap.id));
 await combat({action:'attack',actorId:p.id,targetId:foe.id,moveId:'tackle'},[1]);
 assert.equal(snap.state.turn.resources.actionAvailable,false);assert.equal(snap.state.turn.resources.bonusActionAvailable,true);
 if(process.env.RF3B_WORLD_BROWSER==='true'){
  await host.navigate('/campaigns/'+saved.campaignId+'/fixture-world');
  await host.waitFor("!!document.querySelector('.world-arena-active .combat-action-primary')");
  for(let i=0;i<12;i++){if(!await host.evaluate("!!document.querySelector('.combat-dice-overlay')"))break;await host.evaluate("Array.from(document.querySelectorAll('.combat-dice-overlay button')).find(b=>b.textContent.trim()==='Continue / skip'&&!b.disabled)?.click()");await new Promise(r=>setTimeout(r,250));}
  await host.waitFor("Array.from(document.querySelectorAll('.combat-action-primary')).some(b=>b.querySelector('strong')?.textContent==='Harden'&&!b.disabled)");
  for(const [w,h] of [[1440,900],[390,844]]){
   await host.viewport(w,h);
   const point=await host.evaluate("(()=>{const b=Array.from(document.querySelectorAll('.combat-action-primary')).find(b=>b.querySelector('strong')?.textContent==='Harden');b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:b.contains(document.elementFromPoint(x,y))}})()");
   assert(point.hit,'Harden card inaccessible '+w+'x'+h);
   await host.mouse('mousePressed',point.x,point.y);await host.mouse('mouseReleased',point.x,point.y);
   await host.waitFor("!!document.querySelector('.combat-targeting select')");
   const selection=await host.evaluate("(()=>{const p=document.querySelector('.combat-targeting'),s=p.querySelector('select');return {id:s.value,choices:Array.from(s.options).map(o=>o.value).filter(Boolean),enabled:Array.from(p.querySelectorAll('button')).some(b=>b.textContent.trim()==='Use move'&&!b.disabled)}})()");
   assert.deepEqual(selection,{id:p.id,choices:[p.id],enabled:true});
   await host.evaluate("Array.from(document.querySelectorAll('.combat-targeting button')).find(b=>b.textContent.trim()==='Cancel Targeting').click()");
   console.log('Harden bonus-action picker PASS '+w+'x'+h);
  }
  await host.navigate('/');
 }
 const harden={action:'attack',actorId:p.id,targetId:p.id,moveId:'harden'},version=snap.version;
 await expect(post(path,{expectedVersion:version,command:harden,faces:[]}),202);
 assert.equal((await expect(host.request(path),200)).version,version);
 const result=await combat(harden,[4]),protectedPokemon=result.state.combatants.find(c=>c.id===p.id);
 assert.equal(result.state.turn.resources.actionAvailable,false);assert.equal(result.state.turn.resources.bonusActionAvailable,false);
 assert.equal(protectedPokemon.pokemon.learnedMoves.find(m=>m.moveId==='harden').pp.remaining,4);
 assert.equal(protectedPokemon.modifiers.find(m=>m.kind==='harden').amount,Math.max(0,4+Math.floor((owner.abilityScores.con-10)/2)));
 assert.deepEqual((await expect(host.request(path),200)).state.combatants.find(c=>c.id===p.id).modifiers,protectedPokemon.modifiers);
 await expect(post(path,{expectedVersion:version,command:harden,faces:[4]}),409);
 const events=await database.select().from(campaignEncounterEvents).where(eq(campaignEncounterEvents.encounterId,snap.id));
 const event=events.find(e=>e.version===result.version);assert.equal(event.details.message,result.message);assert.deepEqual(event.details.rolls,result.rolls);
 console.log('Authenticated Staryu Harden PASS: attack then bonus action, pending dice rollback, PP, saved defense and stale replay rejection');
 }
 {
 const starter=starters.find(s=>s.id==='blitzle');assert(starter);
 const saved=await expect(post('/api/campaigns/story',{...input,requestId:randomUUID(),name:'Quick Attack fixture',starter:starter.id}),201);
 const base='/api/campaigns/'+saved.campaignId,roster=await expect(host.request(base+'/character'),200),p=roster.pokemon[0];
 assert(p.data.selected_moves.includes('Quick Attack'));
 let view=await expect(host.request(base+'/adventure'),200),world=initialLiveWorld(view,starter.number);
 for(const [x,y,kind] of [[13,9,'choose'],[25,10,'travel'],[17,7,'discover-encounter']]){
  world={...world,position:{x,y}};const cmd=liveMarkerCommand(view,world,randomUUID());assert(cmd);assert.equal(cmd.command.kind,kind);
  await expect(post(base+'/adventure/commands',cmd),200);const old=view;view=await expect(host.request(base+'/adventure'),200);world=projectLiveWorld(view,world,starter.number,old.world.visitId!==view.world.visitId);
 }
 const prepared=await expect(post(base+'/adventure/commands',require('../src/lib/bellwater-live.ts').liveEncounterCommand(view,randomUUID(),'prepare')),200);
 const path=base+'/encounters/'+prepared.encounterId;let snap=await expect(host.request(path),200);
 const combat=async(command,faces)=>{snap=await expect(post(path,{expectedVersion:snap.version,command,...(faces?{faces}:{})}),200);return snap};
 await combat({action:'register',side:0,selection:{kind:'roster',pokemonId:p.id}});
 await combat({action:'configure',dice:'physical'});await combat({action:'start'},[20,1]);
 assert.equal(snap.state.initiative[snap.state.turn.slotIndex].id,p.id);
 const [row]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,snap.id));
 const owner=row.state.combatants.find(c=>c.id===p.id),foe=row.state.combatants.find(c=>c.sideId==='side-1');
 // Fixture-only placement and exhausted regular movement.
 await database.update(campaignEncounters).set({state:{...row.state,battlefieldTerrain:{},turn:{...row.state.turn,movementRemaining:{...row.state.turn.movementRemaining,[p.id]:0},resources:{actionAvailable:false,bonusActionAvailable:true}},combatants:row.state.combatants.map(c=>c.id===foe.id?{...c,position:{x:15,y:0,elevation:0}}:c.id===p.id?{...c,position:{x:0,y:0,elevation:0}}:c)}}).where(eq(campaignEncounters.id,snap.id));
 const cmd={action:'attack',actorId:p.id,targetId:foe.id,moveId:'quick-attack'},version=snap.version;
 await expect(post(path,{expectedVersion:version,command:cmd,faces:[20]}),202);
 const unchanged=await expect(host.request(path),200);assert.equal(unchanged.version,version);assert.equal(unchanged.state.combatants.find(c=>c.id===p.id).position.x,0);
 const result=await combat(cmd,[20,2,3]);const moved=result.state.combatants.find(c=>c.id===p.id);
 assert.equal(moved.position.x,10);assert.equal(result.state.turn.movementRemaining[p.id],0);assert.equal(result.state.turn.resources.bonusActionAvailable,false);
 assert.equal(moved.pokemon.learnedMoves.find(m=>m.moveId==='quick-attack').pp.remaining,14);
 assert.equal(result.attackBreakdown.quickMovement,10);assert.equal(result.attackBreakdown.damage.final,5);
 await expect(post(path,{expectedVersion:version,command:cmd,faces:[20,2,3]}),409);
 const events=await database.select().from(campaignEncounterEvents).where(eq(campaignEncounterEvents.encounterId,snap.id));
 assert.deepEqual(events.find(e=>e.version===result.version).details.attackBreakdown,result.attackBreakdown);
 console.log('Authenticated Blitzle Quick Attack PASS: bonus-only action, free movement, pending dice rollback, saved position and evidence, stale replay denial');
 }
 {
 const base='/api/campaigns/'+alt.campaignId,p=altRoster.pokemon[0];assert(p.data.selected_moves.includes('String Shot'));
 let view=await expect(host.request(base+'/adventure'),200),world=initialLiveWorld(view,10);
 for(const [x,y,kind] of [[13,9,'choose'],[25,10,'travel'],[17,7,'discover-encounter']]){
  world={...world,position:{x,y}};const cmd=liveMarkerCommand(view,world,randomUUID());assert(cmd);assert.equal(cmd.command.kind,kind);
  await expect(post(base+'/adventure/commands',cmd),200);const old=view;view=await expect(host.request(base+'/adventure'),200);world=projectLiveWorld(view,world,10,old.world.visitId!==view.world.visitId);
 }
 const prepared=await expect(post(base+'/adventure/commands',require('../src/lib/bellwater-live.ts').liveEncounterCommand(view,randomUUID(),'prepare')),200);
 const path=base+'/encounters/'+prepared.encounterId;let snap=await expect(host.request(path),200);
 const combat=async(command,faces)=>{snap=await expect(post(path,{expectedVersion:snap.version,command,...(faces?{faces}:{})}),200);return snap};
 await combat({action:'register',side:0,selection:{kind:'roster',pokemonId:p.id}});
 await combat({action:'configure',dice:'physical'});await combat({action:'start'},[20,1]);
 assert.equal(snap.state.initiative[snap.state.turn.slotIndex].id,p.id);
 let [row]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,snap.id));
 const owner=row.state.combatants.find(c=>c.id===p.id),foe=row.state.combatants.find(c=>c.sideId==='side-1');
 await database.update(campaignEncounters).set({state:{...row.state,combatants:row.state.combatants.map(c=>c.id===foe.id?{...c,position:{...owner.position,x:owner.position.x+5}}:c)}}).where(eq(campaignEncounters.id,snap.id));
 const shot={action:'attack',actorId:p.id,targetId:foe.id,moveId:'string-shot'},old=snap.version;
 await expect(post(path,{expectedVersion:old,command:shot,faces:[]}),202);
 assert.equal((await expect(host.request(path),200)).version,old);
 let result=await combat(shot,[19]);
 const slowed=result.state.combatants.find(c=>c.id===foe.id);
 assert.equal(slowed.currentHP,foe.currentHP);assert.equal(slowed.modifiers.filter(m=>m.kind==='string-shot').length,1);
 assert.equal(result.attackBreakdown.effectText,'Speed reduced by 10 ft (stackable)');
 assert.equal(result.state.combatants.find(c=>c.id===p.id).pokemon.learnedMoves.find(m=>m.moveId==='string-shot').pp.remaining,19);
 await expect(post(path,{expectedVersion:old,command:shot,faces:[19]}),409);
 // Disposable fixture: simulate opposing strings already in place, to test escape via actual player API.
 [row]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,snap.id));
 const stacks=Math.ceil(owner.speed.walking/10);
 await database.update(campaignEncounters).set({state:{...row.state,turn:{...row.state.turn,resources:{actionAvailable:true,bonusActionAvailable:true},movementRemaining:{...row.state.turn.movementRemaining,[p.id]:0}},combatants:row.state.combatants.map(c=>c.id===p.id?{...c,modifiers:Array.from({length:stacks},()=>({kind:'string-shot',sourceId:foe.id,amount:12,expiresRound:11,expiresOnTurn:true}))}:c)}}).where(eq(campaignEncounters.id,snap.id));
 const escape={action:'escape-strings',actorId:p.id},version=snap.version;
 await expect(guest.request(path,'POST',{expectedVersion:version,command:escape,faces:[20]}),404);
 await expect(post(path,{expectedVersion:version,command:escape,faces:[]}),202);
 assert.equal((await expect(host.request(path),200)).version,version);
 result=await combat(escape,[20]);assert(!result.state.combatants.find(c=>c.id===p.id).modifiers.some(m=>m.kind==='string-shot'));
 assert.equal(result.state.turn.resources.actionAvailable,false);assert.equal(result.state.turn.movementRemaining[p.id],owner.speed.walking);
 await expect(post(path,{expectedVersion:version,command:escape,faces:[20]}),409);
 const events=await database.select().from(campaignEncounterEvents).where(eq(campaignEncounterEvents.encounterId,snap.id));
 assert.equal(events.filter(e=>e.kind==='escape-strings').length,1);
 assert.equal(events.find(e=>e.version===result.version).details.message,result.message);
 console.log('Authenticated Caterpie String Shot and escape PASS: no damage, PP, stored effect, physical save, action, movement, authorization and stale replay');
 }
 {
 const starter=starters.find(s=>s.id==='oddish');assert(starter);
 const saved=await expect(post('/api/campaigns/story',{...input,requestId:randomUUID(),name:'Growth fixture',starter:starter.id}),201);
 const base='/api/campaigns/'+saved.campaignId,roster=await expect(host.request(base+'/character'),200),p=roster.pokemon[0];
 assert(p.data.selected_moves.includes('Growth'));
 let view=await expect(host.request(base+'/adventure'),200),world=initialLiveWorld(view,starter.number);
 for(const [x,y,kind] of [[13,9,'choose'],[25,10,'travel'],[17,7,'discover-encounter']]){
  world={...world,position:{x,y}};const cmd=liveMarkerCommand(view,world,randomUUID());assert(cmd);assert.equal(cmd.command.kind,kind);
  await expect(post(base+'/adventure/commands',cmd),200);const old=view;view=await expect(host.request(base+'/adventure'),200);world=projectLiveWorld(view,world,starter.number,old.world.visitId!==view.world.visitId);
 }
 const prepared=await expect(post(base+'/adventure/commands',require('../src/lib/bellwater-live.ts').liveEncounterCommand(view,randomUUID(),'prepare')),200);
 const path=base+'/encounters/'+prepared.encounterId;let snap=await expect(host.request(path),200);
 const combat=async(command,faces)=>{snap=await expect(post(path,{expectedVersion:snap.version,command,...(faces?{faces}:{})}),200);return snap};
 await combat({action:'register',side:0,selection:{kind:'roster',pokemonId:p.id}});
 await combat({action:'configure',dice:'physical'});await combat({action:'start'},[20,1]);
 const cast=await combat({action:'attack',actorId:p.id,targetId:p.id,moveId:'growth'});
 assert.equal(cast.state.combatants.find(c=>c.id===p.id).modifiers.find(m=>m.kind==='growth').targetId,p.id);
 assert.equal(cast.state.combatants.find(c=>c.id===p.id).pokemon.learnedMoves.find(m=>m.moveId==='growth').pp.remaining,19);
 assert.equal(cast.state.turn.resources.actionAvailable,false);
 // Disposable fixture: restore action for focused attack replay and ensure adjacency.
 const [row]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,snap.id));
 const owner=row.state.combatants.find(c=>c.id===p.id),foe=row.state.combatants.find(c=>c.sideId==='side-1');
 await database.update(campaignEncounters).set({state:{...row.state,turn:{...row.state.turn,resources:{actionAvailable:true,bonusActionAvailable:true}},combatants:row.state.combatants.map(c=>c.id===foe.id?{...c,position:{...owner.position,x:owner.position.x+5}}:c)}}).where(eq(campaignEncounters.id,snap.id));
 const attack={action:'attack',actorId:p.id,targetId:foe.id,moveId:'absorb'},version=snap.version;
 await expect(post(path,{expectedVersion:version,command:attack,faces:[19]}),202);
 await expect(post(path,{expectedVersion:version,command:attack,faces:[19,4]}),202);
 assert.equal((await expect(host.request(path),200)).version,version);
 const result=await combat(attack,[19,4,2]);
 assert.deepEqual(result.attackBreakdown.accuracy.bonusDice,[{label:'Growth',sides:4,value:4}]);
 assert.equal(result.attackBreakdown.accuracy.total,19+result.attackBreakdown.accuracy.modifier+4);
 assert.equal(result.attackBreakdown.accuracy.critical,false);
 assert.equal(result.state.turn.resources.actionAvailable,false);
 await expect(post(path,{expectedVersion:version,command:attack,faces:[19,4,2]}),409);
 const events=await database.select().from(campaignEncounterEvents).where(eq(campaignEncounterEvents.encounterId,snap.id));
 assert.deepEqual(events.find(e=>e.version===result.version).details.attackBreakdown,result.attackBreakdown);
 console.log('Authenticated Oddish Growth PASS: linked concentration, bonus dice, pending rollback, archived accuracy evidence, stale replay denial');
 }
 {
 const starter=starters.find(s=>s.id==='carvanha');assert(starter);
 const saved=await expect(post('/api/campaigns/story',{...input,requestId:randomUUID(),name:'Rage fixture',starter:starter.id}),201);
 const base='/api/campaigns/'+saved.campaignId,roster=await expect(host.request(base+'/character'),200),p=roster.pokemon[0];
 assert(p.data.selected_moves.includes('Rage'));assert(p.data.selected_moves.includes('Bite'));
 let view=await expect(host.request(base+'/adventure'),200),world=initialLiveWorld(view,starter.number);
 for(const [x,y,kind] of [[13,9,'choose'],[25,10,'travel'],[17,7,'discover-encounter']]){
  world={...world,position:{x,y}};const cmd=liveMarkerCommand(view,world,randomUUID());assert(cmd);assert.equal(cmd.command.kind,kind);
  await expect(post(base+'/adventure/commands',cmd),200);const old=view;view=await expect(host.request(base+'/adventure'),200);world=projectLiveWorld(view,world,starter.number,old.world.visitId!==view.world.visitId);
 }
 const prepared=await expect(post(base+'/adventure/commands',require('../src/lib/bellwater-live.ts').liveEncounterCommand(view,randomUUID(),'prepare')),200);
 const path=base+'/encounters/'+prepared.encounterId;let snap=await expect(host.request(path),200);
 const combat=async(command,faces)=>{snap=await expect(post(path,{expectedVersion:snap.version,command,...(faces?{faces}:{})}),200);return snap};
 await combat({action:'register',side:0,selection:{kind:'roster',pokemonId:p.id}});
 await combat({action:'configure',dice:'physical'});await combat({action:'start'},[20,1]);
 const before=snap.state.combatants.find(c=>c.id===p.id),ragePP=before.pokemon.learnedMoves.find(m=>m.moveId==='rage').pp.remaining;
 const cast=await combat({action:'attack',actorId:p.id,targetId:p.id,moveId:'rage'});
 assert(cast.state.combatants.find(c=>c.id===p.id).modifiers.some(m=>m.kind==='rage'));
 assert.equal(cast.state.combatants.find(c=>c.id===p.id).pokemon.learnedMoves.find(m=>m.moveId==='rage').pp.remaining,ragePP-1);
 assert.equal(cast.state.turn.resources.actionAvailable,true);assert.equal(cast.state.turn.resources.bonusActionAvailable,false);
 const [row]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,snap.id));
 const owner=row.state.combatants.find(c=>c.id===p.id),foe=row.state.combatants.find(c=>c.sideId==='side-1');
 // Fixture-only adjacency and target HP to avoid accidental battle completion.
 await database.update(campaignEncounters).set({state:{...row.state,combatants:row.state.combatants.map(c=>c.id===foe.id?{...c,armorClass:10,currentHP:100,maximumHP:100,position:{...owner.position,x:owner.position.x+5}}:c)}}).where(eq(campaignEncounters.id,snap.id));
 const attack={action:'attack',actorId:p.id,targetId:foe.id,moveId:'bite'},version=snap.version;
 await expect(post(path,{expectedVersion:version,command:attack,faces:[18]}),202);
 assert.equal((await expect(host.request(path),200)).version,version);
 const result=await combat(attack,[18,3]);
 assert(result.attackBreakdown.accuracy.hit);
 const stats=require('../src/engine/core/move-power.ts').getMoveStats(owner.level,owner.abilityScores,registry.getMove('bite').movePower,registry.getSpecies(owner.pokemon.speciesId).types,'dark');
 assert.equal(result.attackBreakdown.damage.subtotal,3+stats.damageBonus+1);
 assert.equal(result.state.turn.resources.actionAvailable,false);assert.equal(result.state.turn.resources.bonusActionAvailable,false);
 assert(result.state.combatants.find(c=>c.id===p.id).workUpActivity);
 await expect(post(path,{expectedVersion:version,command:attack,faces:[18,3]}),409);
 const events=await database.select().from(campaignEncounterEvents).where(eq(campaignEncounterEvents.encounterId,snap.id));
 assert.deepEqual(events.find(e=>e.version===result.version).details.attackBreakdown,result.attackBreakdown);
 console.log('Authenticated Carvanha Rage PASS: bonus action, one PP, Bite damage bonus, pending dice rollback, persisted evidence and stale replay denial');
 }
 const {speciesData}=require('../src/services/campaign-onboarding.ts');
 for(const s of starters){const data=speciesData(s.id);assert.equal(data.number,s.number);assert.equal(data.data.level,1);assert.equal(data.data.hit_points,s.hp);assert(data.data.selected_moves.length<=4);}
 console.log('All '+starters.length+' starter acquisition payloads PASS');
 console.log('Eligible starter catalog PASS: '+starters.length+' species/forms; non-traditional starter grant and invalid/evolved rejection');
 const saved=await expect(post('/api/campaigns/story',input),201);
 assert.equal(saved.campaignId,input.requestId);
 assert.deepEqual(await expect(post('/api/campaigns/story',input),201),saved);
 await expect(post('/api/campaigns/story',{...input,starter:'squirtle'}),409);
 await expect(guest.request('/api/campaigns/story','POST',input),409);
 const base='/api/campaigns/'+saved.campaignId;
 await expect(guest.request(base+'/adventure'),404);
 const entry=await expect(host.request(base),200);
 assert.equal(entry.campaign.settings.storyVersion,'bellwater-v1');
 assert.equal(entry.campaign.settings.characterImportPolicy,'fresh_start');
 const roster=await expect(host.request(base+'/character'),200);assert.equal(roster.pokemon.length,1);
 const pokemon=roster.pokemon[0];assert.equal(pokemon.number,4);assert.equal(pokemon.data.level,1);
 const progression=await expect(host.request(base+'/progression'),200);assert.equal(progression.policy.revision,1);assert.equal(progression.team.slots[0],pokemon.id);
 const bag=await expect(host.request(base+'/capture-bag'),200);assert.equal(bag.money,1000);assert.equal(bag.stock.pokeball,5);
 const read=()=>expect(host.request(base+'/adventure'),200);
 let view=await read(),state=initialLiveWorld(view,1);assert(supportsLiveWorld(view));assert.equal(view.world.status,'running');
 assert.equal(view.campaign.storyVersion,'bellwater-v1');
 assert.equal(adventureEntry(view,base.replace('/api','')),base.replace('/api','')+'/world');
 await expect(post(base+'/encounters',{kind:'wild'}),403);
 await expect(post(base+'/adventure/definitions',{commandId:randomUUID(),expectedRevision:view.next.revision,template:'bellwater-world'}),403);
 await expect(post(base+'/character',{mode:'new',name:'Extra',starter:'squirtle'}),409);
 const firstRun=view.world.runId;
 async function marker(x,y,kind){
  state={...state,position:{x,y}};const action=liveMarkerCommand(view,state,randomUUID());assert(action);assert.equal(action.command.kind,kind);
  await expect(post(base+'/adventure/commands',action),200);const old=view;view=await read();state=projectLiveWorld(view,state,1,old.world.visitId!==view.world.visitId);
 }
 await marker(13,9,'choose');await marker(25,10,'travel');
 await marker(17,7,'discover-encounter');
 const {liveEncounterCommand}=require('../src/lib/bellwater-live.ts');
 const prepared=await expect(post(base+'/adventure/commands',liveEncounterCommand(view,randomUUID(),'prepare')),200);
 const path=base+'/encounters/'+prepared.encounterId;let snap=await expect(host.request(path),200);
 const combat=async(command,faces)=>{snap=await expect(post(path,{expectedVersion:snap.version,command,...(faces?{faces}:{})}),200);return snap};
 await combat({action:'register',side:0,selection:{kind:'roster',pokemonId:pokemon.id}});
 await combat({action:'configure',dice:'physical'});await combat({action:'start'},[20,1]);
 assert.equal(snap.state.initiative[snap.state.turn.slotIndex].id,pokemon.id);
 const [row]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,snap.id));
 const actor=row.state.combatants.find(a=>a.id===pokemon.id),foe=row.state.combatants.find(a=>a.sideId==='side-1');
 // Fixture-only adjacency and low HP for deterministic victory; all combat and payout go through the real APIs.
 await database.update(campaignEncounters).set({state:{...row.state,combatants:row.state.combatants.map(a=>a.id===foe.id?{...a,currentHP:1,position:{...actor.position,x:actor.position.x+5}}:a)}}).where(eq(campaignEncounters.id,snap.id));
 await combat({action:'attack',actorId:pokemon.id,targetId:foe.id,moveId:'scratch'},[20,4,4]);assert.equal(snap.state.status,'completed');
 const earned=await expect(host.request(base+'/progression'),200);assert.equal(Number(earned.xp.find(p=>p.pokemon_id===pokemon.id).earned_xp),80);
 const funded=await expect(host.request(base+'/capture-bag'),200);assert.equal(funded.money,1100);
 view=await read();await expect(post(base+'/adventure/commands',liveEncounterCommand(view,randomUUID(),'settle')),200);view=await read();state=projectLiveWorld(view,state,1,false);
 await marker(22,3,'travel');await marker(11,7,'choose');await marker(15,7,'choose');
 assert.equal(view.world.status,'completed');assert.equal(view.world.runId,firstRun);assert.equal(view.campaign.status,'active');
 assert.equal(adventureEntry(view,base.replace('/api','')),base.replace('/api','')+'/story');
 await expect(post(base+'/lifecycle',{commandId:randomUUID(),expectedRevision:view.next.revision,command:{kind:'begin',definitionId:view.definitions[0].id}}),409);
 assert.deepEqual(await expect(host.request(base+'/capture-bag'),200),funded);assert.equal(Number((await expect(host.request(base+'/progression'),200)).xp.find(p=>p.pokemon_id===pokemon.id).earned_xp),80);
 assert.equal((await expect(host.request(base+'/character'),200)).pokemon[0].id,pokemon.id);
 const list=await expect(host.request('/api/campaigns'),200);assert.equal(list.find(e=>e.campaign.id===saved.campaignId).adventureStatus,'completed');
 const custom=await expect(post('/api/campaigns',{name:'Standalone fixture',playMode:'solo',experienceType:'encounter',settings:{}}),201);
 assert.equal(custom.campaign.settings.storyVersion,undefined);
 await expect(post('/api/campaigns/'+custom.campaign.id+'/encounters',{kind:'wild'}),201);
 console.log('Story foundation PASS: atomic starter + wallet + progression + authored chapter launch, replay protection, membership scope, no direct battle farming, chapter completion retains active campaign and collection, legacy standalone creation.');
},'rf4b').catch(e=>{console.error(e);process.exitCode=1});
