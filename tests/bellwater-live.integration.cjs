const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {main}=require('./invitation-dev-login.integration.cjs');
main(async({host,guest,database})=>{
 const {campaignPokemon}=require('../src/db/schema/campaigns.ts');
 const {initialLiveWorld,projectLiveWorld,liveMarkerCommand,liveEncounterCommand,supportsLiveWorld}=require('../src/lib/bellwater-live.ts');
 const {worldBattleDestination}=require('../src/lib/world-adventure-bridge.ts');
 const {commandInput}=require('../src/lib/adventure-input.ts');
 const expect=async(p,status)=>{const r=await p;assert.equal(r.status,status,JSON.stringify(r.data));return r.data};
 const post=(url,body)=>host.request(url,'POST',body);
 const {campaign}=await expect(post('/api/campaigns',{name:'Bellwater live disposable',playMode:'solo',dmMode:'automated',ownerIsPlayer:true,settings:{}}),201);
 const base='/api/campaigns/'+campaign.id;
 const {character}=await expect(post(base+'/character',{mode:'new',name:'Fixture container'}),201);
 await database.insert(campaignPokemon).values({characterId:character.id,name:'Charmander',number:4,data:{level:20,armor_class:25,hit_points:200,current_hit_points:200,selected_moves:['Scratch'],stats:Object.fromEntries(['str','dex','con','int','wis','cha'].map(k=>[k,{value:30}]))}});
 const publish=await expect(post(base+'/adventure/definitions',{commandId:randomUUID(),expectedRevision:0,template:'bellwater-world'}),201);
 await expect(post(base+'/lifecycle',{commandId:randomUUID(),expectedRevision:publish.revision,command:{kind:'begin',definitionId:publish.definitionId}}),200);
 const read=()=>expect(host.request(base+'/adventure'),200);
 let view=await read(),s=initialLiveWorld(view,1);
 assert(supportsLiveWorld(view));assert.equal(s.location,'landing');assert.equal(s.followers.length,0);
 await expect(guest.request(base+'/adventure'),404);
 async function marker(x,y,kind){
   s={...s,position:{x,y}};const envelope=liveMarkerCommand(view,s,randomUUID());
   assert(envelope);assert.equal(envelope.command.kind,kind);assert(commandInput.safeParse(envelope).success);
   const receipt=await expect(post(base+'/adventure/commands',envelope),200);
   assert.deepEqual(await expect(post(base+'/adventure/commands',envelope),200),receipt);
   const old=view;view=await read();s=projectLiveWorld(view,s,1,old.world.visitId!==view.world.visitId);
   return receipt;
 }
 await marker(13,9,'choose');assert(!s.availableKeys.includes('ask'));
 await marker(25,10,'travel');assert.equal(s.location,'causeway');
 await marker(15,10,'choose');
 const found=await marker(17,7,'discover-encounter');assert.equal(view.next.state,'discovered');assert(s.gate);
 const opponents=view.next.encounter.opponents;assert(opponents?.length>0);assert(opponents.every(p=>p.number>0&&p.level>0&&p.name));
 const prepare=liveEncounterCommand(view,randomUUID(),'prepare');
 const made=await expect(post(base+'/adventure/commands',prepare),200);view=await read();
 assert.equal(view.next.encounter.encounterId,made.encounterId);assert(worldBattleDestination(view).endsWith(made.encounterId));
 const saved=await expect(host.request(base+'/encounters/'+made.encounterId),200);
 assert.deepEqual(saved.state.combatants.filter(p=>p.sideId==='side-1').map(p=>({name:p.name,level:p.level})),opponents.map(p=>({name:p.name,level:p.level})));
 if(process.env.RF3B_WORLD_BROWSER==='true'){await host.navigate('/campaigns/'+campaign.id+'/fixture-world');await host.waitFor("!!document.querySelector('.world-battle-prep')");}
 const ended=await expect(host.request(base+'/encounters/'+made.encounterId,'PATCH',{action:'terminate',expectedVersion:saved.version}),200);
 if(process.env.RF3B_WORLD_BROWSER==='true'){await host.waitFor("!!document.querySelector('.battle-archive')&&Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Return to overworld')");assert(await host.evaluate("!Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='View Results')"));console.log('Automatic saved battle results transition PASS');}
 view=await read();assert.equal(view.next.state,'results');assert.equal(view.next.encounter.version,ended.version);
 const settle=liveEncounterCommand(view,randomUUID(),'settle');assert.equal(settle.command.linkId,found.linkId);
 const receipt=await expect(post(base+'/adventure/commands',settle),200);
 assert.deepEqual(await expect(post(base+'/adventure/commands',settle),200),receipt);
 view=await read();s=projectLiveWorld(view,s,1,false);assert(!s.gate);assert(!s.availableKeys.includes('reed-wild'));
 await marker(22,3,'travel');assert.equal(s.location,'tower');assert(!s.availableKeys.includes('report'));
 await marker(11,7,'choose');assert(s.availableKeys.includes('report'));assert.equal(view.world.objectives.find(o=>o.key==='signal').status,'completed');
 await marker(15,7,'choose');assert.equal(view.next.state,'completed');
 const reloaded=await read();assert.equal(reloaded.next.state,'completed');
 const {adventureEntry}=require('../src/lib/rpg-entry.ts');assert.equal(adventureEntry(reloaded,'/campaigns/'+campaign.id),'/campaigns/'+campaign.id+'/history');
 const list=await expect(host.request('/api/campaigns'),200);assert.equal(list.find(e=>e.campaign.id===campaign.id).adventureStatus,'completed');
 await expect(post(base+'/lifecycle',{commandId:randomUUID(),expectedRevision:reloaded.next.revision,command:{kind:'begin',definitionId:publish.definitionId}}),409);
 await expect(post(base+'/encounters',{kind:'wild'}),409);
 console.log('Completed adventure is journal-only: restart and new encounter rejected.');assert(reloaded.journal.some(e=>e.kind==='encounter-settled'));assert.equal(initialLiveWorld(reloaded,1).location,'tower');
 if(process.env.RF3B_WORLD_BROWSER==='true'){
 const route='/campaigns/'+campaign.id+'/fixture-world';
 await host.navigate(route);await host.waitFor("!!document.querySelector('[data-world-completion][open]')");
 for(const [w,h] of [[320,757],[757,320],[1440,900]]){await host.viewport(w,h);await new Promise(r=>setTimeout(r,150));assert(await host.evaluate("(()=>{const d=document.querySelector('[data-world-completion]'),r=d.getBoundingClientRect(),b=d.querySelector('footer a'),q=b.getBoundingClientRect();return r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2))})()"),'Completion layout '+w+'x'+h);}
 assert(await host.evaluate("document.querySelector('[data-world-completion] footer a').getAttribute('href').endsWith('/history')&&!document.querySelector('[data-world-completion] footer button')"));
 assert.equal((await read()).next.state,'completed');
 console.log('Completion modal PASS: saved conclusion, responsive layout and journal-only exit.');
 }
 console.log('Bellwater live: authenticated publish, travel, discovery, preparation, exact saved encounter, cancellation settlement, idempotency, objective completion, refresh and membership isolation PASS.');
},'rf3b').catch(e=>{console.error(e);process.exitCode=1});
