const assert=require('node:assert/strict');
const {eq,sql}=require('drizzle-orm');
const {main}=require('./invitation-dev-login.integration.cjs');
main(async({host,guest,database})=>{
 const {campaignPokemon,campaignEncounters}=require('../src/db/schema/campaigns.ts');
 const {speciesData}=require('../src/services/campaign-onboarding.ts');
 const {terminalHealth}=require('../src/engine/core/persistent-health.ts');
 const expect=async(p,status)=>{const r=await p;assert.equal(r.status,status,JSON.stringify(r.data));return r.data};
 const post=(url,body)=>host.request(url,'POST',body);
 async function fixture(hp){
  const {campaign}=await expect(post('/api/campaigns',{name:'Persistent health fixture',playMode:'solo',dmMode:'automated',settings:{}}),201);
  const base='/api/campaigns/'+campaign.id;
  const policy=await expect(post(base+'/progression',{kind:'policy',expectedRevision:0,settings:{persistentResources:{hp,pp:false,status:false}}}),200);
  assert.equal(policy.settings.persistentResources.hp,hp);
  const {character}=await expect(post(base+'/character',{mode:'new',name:'Fixture'}),201);
  const [first,reserve]=await database.insert(campaignPokemon).values(['charmander','squirtle'].map(speciesId=>({characterId:character.id,...speciesData(speciesId)}))).returning();
  await expect(post(base+'/progression',{kind:'team',expectedRevision:0,slots:[first.id,reserve.id,null,null,null,null]}),200);
  const read=()=>expect(host.request(base+'/character'),200);
  async function setup(){
   let snap=await expect(post(base+'/encounters',{kind:'wild'}),201);
   const path=base+'/encounters/'+snap.id;
   async function command(c){snap=await expect(post(path,{expectedVersion:snap.version,command:c}),200);return snap}
   await command({action:'register',side:0,selection:{kind:'roster',pokemonId:first.id}});
   await command({action:'register',side:0,selection:{kind:'roster',pokemonId:reserve.id},reserve:true});
   await command({action:'register',side:1,selection:{kind:'species',speciesId:'bulbasaur'}});
   return {get snap(){return snap},path,command};
  }
  const cancelled=await setup();
  await expect(host.request(cancelled.path,'PATCH',{action:'terminate',expectedVersion:cancelled.snap.version}),200);
  assert.deepEqual((await read()).pokemon.map(p=>p.data.current_hit_points),[null,null]);
  const competing=await setup();
  const battle=await setup();await battle.command({action:'start'});
  const snap=await expect(host.request(battle.path),200);assert.equal(snap.state.status,'active');
  const {rows:[enrolled]}=await database.execute(sql`select first_entry_version,reserved from encounter_progression_roster where encounter_id=${snap.id} and pokemon_id=${first.id}`);
  assert(enrolled.reserved&&enrolled.first_entry_version>0);
  // Inject controlled damage into the disposable saved snapshot, not the real campaign.
  const [row]=await database.select().from(campaignEncounters).where(eq(campaignEncounters.id,snap.id));
  const wounded=row.state.combatants.map(a=>a.id===first.id?{...a,currentHP:Math.max(1,a.maximumHP-3)}:a);
  await database.update(campaignEncounters).set({state:{...row.state,combatants:wounded}}).where(eq(campaignEncounters.id,snap.id));
  const done=await expect(host.request(battle.path,'PATCH',{action:'terminate',expectedVersion:snap.version}),200);
  const final=await read(),saved=final.pokemon.find(p=>p.id===first.id),unused=final.pokemon.find(p=>p.id===reserve.id);
  const expected=Math.max(1,first.data.hit_points-3);
  assert.equal(saved.data.current_hit_points,hp?expected:null);
  assert.equal(unused.data.current_hit_points,null);
  await expect(host.request(battle.path,'PATCH',{action:'terminate',expectedVersion:snap.version}),409);
  assert.equal((await read()).pokemon.find(p=>p.id===first.id).data.current_hit_points,hp?expected:null);
  assert.equal((await database.execute(sql`select count(*)::int as n from encounter_progression_roster where encounter_id=${snap.id} and reserved`)).rows[0].n,0);
  const faint={...done.state,combatants:done.state.combatants.map(a=>a.id===first.id?{...a,currentHP:0}:a)};
  assert.equal(terminalHealth(faint,[{pokemonId:first.id,trainerId:character.id,entered:true}])[0].hp,0);
  const next=await setup();assert.equal(next.snap.state.combatants.find(a=>a.id===first.id).currentHP,hp?expected:first.data.hit_points);
  if(hp)await expect(post(competing.path,{expectedVersion:competing.snap.version,command:{action:'start'}}),409);
  await expect(guest.request(base+'/character'),404);
  console.log('Persistent HP '+(hp?'enabled':'disabled')+': cancellation, entered damage, unused reserve, stale replay, next battle, zero HP projection and scope PASS.');
 }
 await fixture(true);await fixture(false);
},'rf4b').catch(e=>{console.error(e);process.exitCode=1});
