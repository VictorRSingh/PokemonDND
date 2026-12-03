const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {setTimeout:sleep}=require('node:timers/promises');
const {main}=require('./invitation-dev-login.integration.cjs');
main(async({host,guest,database})=>{
 const {campaignPokemon}=require('../src/db/schema/campaigns.ts');
 const {worldIntentToCommand}=require('../src/lib/world-adventure-bridge.ts');
 const expect=async(p,status)=>{const r=await p;assert.equal(r.status,status,JSON.stringify(r.data));return r.data};
 const post=(url,body)=>host.request(url,'POST',body);
 const {campaign}=await expect(post('/api/campaigns',{name:'World modal fixture',playMode:'solo',dmMode:'automated',ownerIsPlayer:true,settings:{}}),201);
 const base='/api/campaigns/'+campaign.id,route='/campaigns/'+campaign.id+'/fixture-world';
 const {character}=await expect(post(base+'/character',{mode:'new',name:'Fixture trainer'}),201);
 const [pk]=await database.insert(campaignPokemon).values({characterId:character.id,name:'Charmander',number:4,data:{level:5,armor_class:13,hit_points:30,current_hit_points:30,selected_moves:['Scratch','Ember'],stats:Object.fromEntries(['str','dex','con','int','wis','cha'].map(k=>[k,{value:15}]))}}).returning();
 const published=await expect(post(base+'/adventure/definitions',{commandId:randomUUID(),expectedRevision:0,template:'bellwater-world'}),201);
 await expect(post(base+'/lifecycle',{commandId:randomUUID(),expectedRevision:published.revision,command:{kind:'begin',definitionId:published.definitionId}}),200);
 const read=()=>expect(host.request(base+'/adventure'),200);
 const act=async(kind,key)=>expect(post(base+'/adventure/commands',worldIntentToCommand(await read(),{kind,key},randomUUID())),200);
 const wait=expr=>host.waitFor(expr);
 const click=async(label)=>host.evaluate('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()=== '+JSON.stringify(label)+'&&!b.disabled).click()');
 const load=async()=>{await host.navigate(route);await wait("!!document.querySelector('canvas[aria-label^=\"Pixel-art map\"]')");};
 const samePage=async()=>{assert.equal(await host.evaluate('location.pathname'),route);assert(await host.evaluate('window.fixtureCanvas===document.querySelector("canvas[aria-label^=\\"Pixel-art map\\"]")'));};
 const layout=async()=>{for(const [w,h] of [[1440,900],[390,844],[360,800],[844,390]]){await host.viewport(w,h);await sleep(100);assert(await host.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'));const fits=await host.evaluate("(()=>{const d=document.querySelector('dialog[open]');if(!d)return true;const r=d.getBoundingClientRect();return r.x>=-1&&r.y>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})()");assert(fits,'Modal outside viewport '+w+'x'+h);assert(await host.evaluate("(()=>{const d=document.querySelector('dialog[open]');if(!d)return true;const r=d.getBoundingClientRect();return r.height<=innerHeight*.83+2&&r.width<innerWidth-10})()"),'Modal must leave world visible '+w+'x'+h);console.log('World viewport PASS '+w+'x'+h);}};
 await load();await layout();await host.viewport(390,844);await wait('window.charmanderFrames.some(f=>f[0]===320&&f[3]===32&&f[4]===40)');
 const position=()=>host.evaluate("Array.from(document.querySelectorAll('div')).find(e=>/^Reed Landing \\/ \\d+, \\d+$/.test(e.textContent))?.textContent");
 const before=await position();assert(before);
 const xy=await host.evaluate("(()=>{const r=document.querySelector('[aria-label=\"Movement joystick\"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2-25}})()");
 await host.mouse('mousePressed',xy.x,xy.y);await sleep(450);await host.mouse('mouseReleased',xy.x,xy.y);await sleep(220);
 const moved=await position();assert.notEqual(moved,before);assert(await host.evaluate('new Set(window.charmanderFrames.filter(f=>f[0]===256&&f[3]===32&&f[4]===32).map(f=>f[1])).size>=2'));console.log('Charmander native-size walk and idle frames PASS');await sleep(350);assert.equal(await position(),moved);
 await click('Quests');await wait("document.body.innerText.includes('Quests & journal')");await host.evaluate("document.querySelector('[aria-label=\"Close world panel\"]').click()");
 await act('travel','east');await act('discover-encounter','reed-wild');await load();
 await wait("!!document.querySelector('dialog[open]')&&document.body.innerText.includes('Accept battle')");await layout();
 await host.evaluate("void(window.fixtureCanvas=document.querySelector('canvas[aria-label^=\"Pixel-art map\"]'))");
 assert(await host.evaluate("document.querySelector('[aria-label=\"Movement joystick\"]').disabled"));
 await click('Pass by');await wait("!document.querySelector('dialog[open]')");await samePage();assert(['scene','exploration'].includes((await read()).next.state));
 assert.equal((await expect(host.request(base+'/encounters'),200)).length,0);
 await act('travel','north');await act('discover-encounter','gate');await load();
 await wait("!!document.querySelector('dialog[open]')&&document.body.innerText.includes('Accept battle')");
 await host.evaluate("void(window.fixtureCanvas=document.querySelector('canvas[aria-label^=\"Pixel-art map\"]'))");
 await click('Accept battle');await wait("!!document.querySelector('.world-battle-prep')");await samePage();await layout();assert(await host.evaluate("!document.querySelector('.world-prep-map').open"));
 const v=await read(),id=v.next.encounter.encounterId;assert.equal(v.next.state,'preparation');assert(id);
 await expect(guest.request(base+'/encounters/'+id),404);
 await host.evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.startsWith('Add active')&&!b.disabled).click()");await wait("Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Begin Battle'&&!b.disabled)");
 await click('Begin Battle');await wait("!!document.querySelector('.immersive-combat')");await samePage();
 await layout();
 // Verify the 320px portrait reported by the owner and a short landscape phone.
 for(const [w,h] of [[320,757],[757,320],[768,768],[1440,900]]){
  await host.viewport(w,h);await sleep(220);
  const hud=await host.evaluate("(()=>{const arena=document.querySelector('.world-arena-active'),map=arena.querySelector('.hud-grid'),tile=map.querySelector('[data-combat-position]'),moves=arena.querySelector('.combat-direct-actions'),field=arena.querySelector('.hud-center'),button=arena.querySelector('.hud-end-turn');return {tile:tile.getBoundingClientRect().width,map:map.clientHeight,side:moves.getBoundingClientRect().left>=field.getBoundingClientRect().right-1,columns:getComputedStyle(moves).gridTemplateColumns,action:button.getBoundingClientRect().height,orientation:!!arena.querySelector('.world-battle-orientation'),overflow:document.documentElement.scrollWidth>innerWidth}})()");
  assert(hud.tile>=31&&hud.map>=55&&hud.action>=42&&!hud.overflow,JSON.stringify({w,h,...hud}));
  if(w===320){assert(hud.orientation);assert(hud.columns.split(' ').length===2);}
  else assert(hud.side,'Move cards should be beside the map in landscape/desktop');
  const art=await host.evaluate("(()=>{const a=document.querySelector('.world-arena-active'),tiles=[...a.querySelectorAll('[data-combat-position]')],menu=a.querySelector('.hud-header .combat-lifecycle summary'),moves=a.querySelector('.combat-direct-actions'),r=menu.getBoundingClientRect(),m=moves.getBoundingClientRect();return {world:a.dataset.worldArea,painted:tiles.every(t=>t.style.backgroundImage.includes('data:image/svg+xml')),textures:new Set(tiles.map(t=>t.style.backgroundImage)).size,menuOverlap:r.left<m.right&&r.right>m.left&&r.top<m.bottom&&r.bottom>m.top,rosterInMenu:!!a.querySelector('.combat-lifecycle .hud-rosters'),floatingRoster:!!a.querySelector('.hud-field .hud-rosters')}})()");
  assert(art.painted&&art.textures>1&&art.rosterInMenu&&!art.floatingRoster&&!art.menuOverlap,JSON.stringify(art));
  console.log('Readable tactical HUD PASS '+w+'x'+h+' '+JSON.stringify(hud));
 }
 await host.viewport(320,757);await sleep(150);
 // Turn and dice notices legitimately intercept pointer input; dismiss before testing map controls.
 for(let i=0;i<12;i++){if(!await host.evaluate("!!document.querySelector('.combat-dice-overlay')"))break;await host.evaluate("Array.from(document.querySelectorAll('.combat-dice-overlay button')).find(b=>b.textContent.trim()==='Continue / skip'&&!b.disabled)?.click()");await sleep(300);}
 await wait("!document.querySelector('.combat-dice-overlay')&&!document.querySelector('.hud-field').disabled");
 await host.evaluate("document.querySelector('.world-embedded-battle').scrollTop=0");await sleep(100);
 // Real hit-testing of the consolidated menu and the nested roster.
 const menuPoint=await host.evaluate("(()=>{const b=document.querySelector('.hud-header .combat-lifecycle summary'),r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:b.contains(document.elementFromPoint(x,y))}})()");
 assert(menuPoint.hit,'Battle menu inaccessible');
 await host.mouse('mousePressed',menuPoint.x,menuPoint.y);await host.mouse('mouseReleased',menuPoint.x,menuPoint.y);
 await wait("!!document.querySelector('.hud-header .combat-lifecycle[open]')");
 await host.evaluate("document.querySelector('.combat-lifecycle .hud-rosters summary').click()");
 await wait("!!document.querySelector('.combat-lifecycle .hud-rosters[open] .battle-teams')");
 await host.evaluate("document.querySelector('.combat-lifecycle .hud-rosters .hud-roster-heading button').click();document.querySelector('.hud-header .combat-lifecycle summary').click()");
 await wait("!document.querySelector('.hud-header .combat-lifecycle[open]')");
 const zoomPoint=await host.evaluate("(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>x.getAttribute('aria-label')==='Zoom in');const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return {x,y,hit:b.contains(t),interceptor:t?.outerHTML.slice(0,350),before:document.querySelector('[data-combat-position]').getBoundingClientRect().width}})()");
 assert(zoomPoint.hit,'Zoom control must be pointer-accessible '+JSON.stringify(zoomPoint));
 await host.mouse('mousePressed',zoomPoint.x,zoomPoint.y);await host.mouse('mouseReleased',zoomPoint.x,zoomPoint.y);await sleep(120);
 assert(await host.evaluate('document.querySelector("[data-combat-position]").getBoundingClientRect().width>'+zoomPoint.before));
 await host.viewport(1440,900);
 const battle=await expect(host.request(base+'/encounters/'+id),200);assert.equal(battle.state.status,'active');assert(battle.state.combatants.some(p=>p.id===pk.id));
 await expect(host.request(base+'/encounters/'+id,'PATCH',{action:'terminate',expectedVersion:battle.version}),200);
 await wait("document.body.innerText.includes('Return to overworld')&&!!document.querySelector('.battle-archive')");
 // Check a real pointer can hit the return button, not merely invoke DOM click().
 await layout();await host.viewport(390,844);
 const returnPoint=await host.evaluate("(()=>{const d=document.querySelector('dialog[open]'),b=Array.from(d.querySelectorAll('button')).find(x=>x.textContent.trim()==='Return to overworld');const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,enabled:!b.disabled,hit:b.contains(document.elementFromPoint(x,y)),scenery:!!d.querySelector('.archive-page')}})()");
 assert(returnPoint.enabled&&returnPoint.hit&&!returnPoint.scenery,'Return button must be visible and pointer-accessible without standalone scenery');
 await host.mouse('mousePressed',returnPoint.x,returnPoint.y);await host.mouse('mouseReleased',returnPoint.x,returnPoint.y);await wait("!document.querySelector('dialog[open]')");await samePage();
 const settled=await read();assert(settled.journal.some(e=>e.kind==='encounter-settled'));assert.equal(settled.world.location,'tower');
 await host.navigate(route);await wait("!!document.querySelector('canvas[aria-label^=\"Pixel-art map\"]')");assert(!(await host.evaluate("!!document.querySelector('dialog[open]')")));
 // Reproduce terminating before adding any player Pokemon, then reloading the saved results.
 const fresh=(await expect(post('/api/campaigns',{name:'Preparation termination fixture',playMode:'solo',dmMode:'automated',ownerIsPlayer:true,settings:{}}),201)).campaign;
 const freshBase='/api/campaigns/'+fresh.id,freshRoute='/campaigns/'+fresh.id+'/fixture-world';
 const freshTrainer=(await expect(post(freshBase+'/character',{mode:'new',name:'Fixture trainer'}),201)).character;
 await database.insert(campaignPokemon).values({characterId:freshTrainer.id,name:pk.name,number:pk.number,data:pk.data});
 const def=await expect(post(freshBase+'/adventure/definitions',{commandId:randomUUID(),expectedRevision:0,template:'bellwater-world'}),201);
 await expect(post(freshBase+'/lifecycle',{commandId:randomUUID(),expectedRevision:def.revision,command:{kind:'begin',definitionId:def.definitionId}}),200);
 const freshRead=()=>expect(host.request(freshBase+'/adventure'),200);
 for(const [kind,key] of [['travel','east'],['discover-encounter','reed-wild']])await expect(post(freshBase+'/adventure/commands',worldIntentToCommand(await freshRead(),{kind,key},randomUUID())),200);
 await host.navigate(freshRoute);await wait("!!document.querySelector('dialog[open]')");await click('Accept battle');await wait("!!document.querySelector('.world-battle-prep')");
 const prep=(await freshRead()).next.encounter;assert(prep.encounterId);
 const snap=await expect(host.request(freshBase+'/encounters/'+prep.encounterId),200);assert.equal(snap.state.status,'setup');
 await expect(host.request(freshBase+'/encounters/'+prep.encounterId,'PATCH',{action:'terminate',expectedVersion:snap.version}),200);
 await host.navigate(freshRoute);await wait("!!document.querySelector('.battle-archive')&&Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Return to overworld'&&!b.disabled)");
 for(const [w,h] of [[1440,900],[390,844],[844,390]]){await host.viewport(w,h);await sleep(100);assert(await host.evaluate("(()=>{const d=document.querySelector('dialog[open]'),b=Array.from(d.querySelectorAll('button')).find(x=>x.textContent.trim()==='Return to overworld'),r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&!d.querySelector('.archive-page')})()"),'Preparation termination return button inaccessible');}
 const point=await host.evaluate("(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>x.textContent.trim()==='Return to overworld'),r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
 await host.mouse('mousePressed',point.x,point.y);await host.mouse('mouseReleased',point.x,point.y);await wait("!document.querySelector('dialog[open]')");assert.equal(await host.evaluate('location.pathname'),freshRoute);assert((await freshRead()).journal.some(e=>e.kind==='encounter-settled'));
 console.log('Terminated setup, reload, visible return footer and physical pointer settlement PASS');
 console.log('Authenticated native world modal: joystick, quests, decline, accept, preparation, actual saved combat start, termination/results, settlement, same canvas and route, reload and access isolation PASS.');
},'rf3b').catch(e=>{console.error(e);process.exitCode=1});
