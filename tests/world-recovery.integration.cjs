const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{eq,sql}=require('drizzle-orm');
const {main}=require('./invitation-dev-login.integration.cjs');
main(async({host,guest,database})=>{
 const {campaignPokemon}=require('../src/db/schema/campaigns.ts');
 const {speciesData}=require('../src/services/campaign-onboarding.ts');
 const expect=async(p,status)=>{const r=await p;assert.equal(r.status,status,JSON.stringify(r.data));return r.data};
 const post=(url,body)=>host.request(url,'POST',body);
 const {campaign}=await expect(post('/api/campaigns',{name:'Recovery fixture',playMode:'solo',dmMode:'automated',settings:{}}),201);
 const base='/api/campaigns/'+campaign.id;
 const policy=await expect(post(base+'/progression',{kind:'policy',expectedRevision:0,settings:{persistentResources:{hp:true,pp:false,status:false}}}),200);
 const {character}=await expect(post(base+'/character',{mode:'new',name:'Fixture'}),201);
 const [a,b,stored]=await database.insert(campaignPokemon).values(['charmander','squirtle','bulbasaur'].map((speciesId,i)=>{const row=speciesData(speciesId);return {characterId:character.id,...row,data:{...row.data,current_hit_points:i===0?0:1}};})).returning();
 await expect(post(base+'/progression',{kind:'team',expectedRevision:0,slots:[a.id,b.id,null,null,null,null]}),200);
 const pub=await expect(post(base+'/adventure/definitions',{commandId:randomUUID(),expectedRevision:0,template:'bellwater-world'}),201);
 await expect(post(base+'/lifecycle',{commandId:randomUUID(),expectedRevision:pub.revision,command:{kind:'begin',definitionId:pub.definitionId}}),200);
 const read=()=>expect(host.request(base+'/adventure'),200),roster=()=>expect(host.request(base+'/character'),200);
 const cmd=async(kind,extra={})=>{const v=await read();return {commandId:randomUUID(),expectedRevision:v.next.revision,command:{kind,visitId:v.world.visitId,...extra}}};
 await database.execute(sql`insert into campaign_pokemon_progression(campaign_id,pokemon_id,anchor_level,earned_xp,table_version) values (${campaign.id},${a.id},1,200,${policy.ruleTableVersion})`);
 const heal=await cmd('heal-party');
 await expect(guest.request(base+'/adventure/commands','POST',heal),404);
 const result=await expect(post(base+'/adventure/commands',heal),200);assert.equal(result.healed,2);assert.equal(result.restored,a.data.hit_points+b.data.hit_points-1);
 assert.deepEqual(await expect(post(base+'/adventure/commands',heal),200),result);
 const r=await roster();const revived=r.pokemon.find(x=>x.id===a.id);assert.equal(revived.data.current_level,2);assert(revived.data.hit_points>a.data.hit_points);assert.equal(revived.data.current_hit_points,revived.data.hit_points);assert.equal(r.pokemon.find(x=>x.id===b.id).data.current_hit_points,b.data.hit_points);
 assert.equal(r.pokemon.find(x=>x.id===stored.id).data.current_hit_points,1);
 const repeat=await expect(post(base+'/adventure/commands',await cmd('heal-party')),200);assert.equal(repeat.restored,0);
 await expect(post(base+'/adventure/commands',await cmd('travel',{connectionId:'east'})),200);
 await expect(post(base+'/adventure/commands',await cmd('heal-party')),409);
 await expect(post(base+'/adventure/commands',await cmd('travel',{connectionId:'west'})),200);
 await database.update(campaignPokemon).set({data:{...a.data,current_hit_points:0}}).where(eq(campaignPokemon.id,a.id));
 const healed=await expect(post(base+'/adventure/commands',await cmd('heal-party')),200);assert.equal(healed.healed,1);
 assert((await read()).journal.some(e=>e.kind==='party-healed'));
 // Reproduce persisted total-party fainting on a fresh page, including a healthy stored Pokemon.
 await expect(post(base+'/adventure/commands',await cmd('travel',{connectionId:'east'})),200);
 await expect(post(base+'/adventure/commands',await cmd('travel',{connectionId:'north'})),200);
 for(const id of [a.id,b.id]){const current=(await roster()).pokemon.find(p=>p.id===id);await database.update(campaignPokemon).set({data:{...current.data,current_hit_points:0}}).where(eq(campaignPokemon.id,id));}
 const route='/campaigns/'+campaign.id+'/fixture-world';
 await host.navigate(route);await host.waitFor("!!document.querySelector('[data-world-recovery][open]')&&!!document.querySelector('canvas[aria-label^=\"Pixel-art map\"]')");
 const click=async label=>{const pt=await host.evaluate("(()=>{const b=Array.from(document.querySelectorAll('[data-world-recovery] button')).find(e=>e.textContent.trim()==="+JSON.stringify(label)+"),r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:b.contains(document.elementFromPoint(x,y)),disabled:b.disabled}})()");assert(pt.hit&&!pt.disabled,JSON.stringify({label,...pt}));await host.mouse('mousePressed',pt.x,pt.y);await host.mouse('mouseReleased',pt.x,pt.y);};
 for(const [w,h] of [[320,757],[757,320],[1440,900]]){await host.viewport(w,h);await new Promise(r=>setTimeout(r,150));assert(await host.evaluate("(()=>{const d=document.querySelector('[data-world-recovery]'),r=d.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&d.textContent.includes('Your party fainted')&&document.querySelector('[aria-label=\"Movement joystick\"]').disabled})()"),'Recovery layout '+w+'x'+h);}
 await click('Return to Glass Causeway');await host.waitFor("Array.from(document.querySelectorAll('[data-world-recovery] button')).some(b=>b.textContent==='Return to Reed Landing'&&!b.disabled)");
 await click('Return to Reed Landing');await host.waitFor("Array.from(document.querySelectorAll('[data-world-recovery] button')).some(b=>b.textContent==='Heal party'&&!b.disabled)");
 await host.navigate(route);await host.waitFor("Array.from(document.querySelectorAll('[data-world-recovery] button')).some(b=>b.textContent==='Heal party'&&!b.disabled)");
 await click('Heal party');await host.waitFor("!document.querySelector('[data-world-recovery]')&&!document.querySelector('[aria-label=\"Movement joystick\"]').disabled");
 assert.equal((await read()).world.location,'landing');const recovered=await roster();for(const id of [a.id,b.id]){const row=recovered.pokemon.find(p=>p.id===id);assert.equal(row.data.current_hit_points,row.data.hit_points);}
 assert.equal(recovered.pokemon.find(p=>p.id===stored.id).data.current_hit_points,1);assert.equal(await host.evaluate('location.pathname'),route);
 console.log('Persisted full-party fainting, reload, safe return and recovery modal pointer flow PASS');
 console.log('Recovery PASS: fainted and injured team, stored collection untouched, idempotent replay, full-health repeat, wrong scene and foreign member rejected.');
},'rf4b').catch(e=>{console.error(e);process.exitCode=1});
