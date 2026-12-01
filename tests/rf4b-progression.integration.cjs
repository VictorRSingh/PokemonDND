const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {sql}=require('drizzle-orm');
const {main}=require('./invitation-dev-login.integration.cjs');
let checks=0;
const post=(client,path,body)=>client.request(path,'POST',body);
async function expect(response,status,message){
  const result=await response;
  assert.equal(result.status,status,message+' / '+(result.data?.error??''));
  checks++;
  return result.data;
}
async function createCampaign(client,settings={},multi=false){
  const {campaign}=await expect(post(client,'/api/campaigns',{
    name:'RF.4B '+randomUUID(),playMode:multi?'multiplayer':'solo',dmMode:multi?'human':'automated',settings,
  }),201,'Create campaign');
  return '/api/campaigns/'+campaign.id;
}
async function admit(host,guest,base){
  const invite=await expect(post(host,base+'/invitations',{hours:1,maxUses:1}),201,'Invite player');
  await expect(post(guest,'/api/campaigns/join',{code:invite.code}),200,'Join campaign');
}
const getProgress=(client,base)=>expect(client.request(base+'/progression'),200,'Read progression');
const progress=(client,base,body,status=200)=>expect(post(client,base+'/progression',body),status,body.kind);
const policy=(client,base,settings={},status=200,expectedRevision=0)=>progress(client,base,{kind:'policy',expectedRevision,settings},status);
const six=(ids=[])=>Array.from({length:6},(_,i)=>ids[i]??null);
const team=(client,base,ids,expectedRevision=0,status=200)=>progress(client,base,{kind:'team',expectedRevision,slots:six(ids)},status);
async function character(client,base,body){
  return expect(post(client,base+'/character',body),201,'Campaign trainer');
}
async function openBattle(client,base){
  const first=await expect(post(client,base+'/encounters',{kind:'wild'}),201,'Start preparation');
  let snapshot=first;
  const path=base+'/encounters/'+first.id;
  return {
    id:first.id,path,
    get saved(){return snapshot;},
    async command(c,status=200,options={}){
      const response=await expect(post(client,path,{expectedVersion:snapshot.version,command:c,...options}),status,c.action);
      if(status===200)snapshot=response;
      return response;
    },
    async patch(action,status=200){
      const response=await expect(client.request(path,'PATCH',{expectedVersion:snapshot.version,action}),status,action);
      if(status===200)snapshot=response;
      return response;
    },
  };
}
const register=(pokemonId,reserve=false)=>({action:'register',side:0,selection:{kind:'roster',pokemonId},reserve});
const foe={action:'register',side:1,selection:{kind:'species',speciesId:'bulbasaur'}};
const start={action:'start'};

async function ownership({database,host,guest}){
  const {characters,pokemon}=require('../src/db/schema/game.ts');
  const {campaignPokemon}=require('../src/db/schema/campaigns.ts');
  const {speciesData}=require('../src/services/campaign-onboarding.ts');
  const {eq}=require('drizzle-orm');
  const hostId=(await expect(host.request('/fixture-session'),200,'Owner session')).user.id;
  const guestId=(await expect(guest.request('/fixture-session'),200,'Guest session')).user.id;
  const [source]=await database.insert(characters).values({userId:hostId,name:'Seven collection'}).returning();
  const personal=await database.insert(pokemon).values(Array.from({length:7},(_,i)=>({
    characterId:source.id,...speciesData(i<6?'charmander':'squirtle'),
  }))).returning();
  const [guestSource]=await database.insert(characters).values({userId:guestId,name:'Guest source'}).returning();
  await database.insert(pokemon).values({characterId:guestSource.id,...speciesData('squirtle')});

  const managed=await createCampaign(host);
  const legacy=await openBattle(host,managed);
  assert.equal((await getProgress(host,managed)).policy,null);
  await policy(host,managed,{starters:['missing-species']},400);
  await policy(host,managed,{starters:['pidgey','squirtle']});
  await expect(post(host,managed+'/character',{mode:'import',sourceCharacterId:guestSource.id}),404,'Personal scope');
  const copied=await character(host,managed,{mode:'import',sourceCharacterId:source.id});
  assert.equal(copied.pokemon.length,7);
  assert(copied.pokemon.every(row=>personal.every(record=>row.id!==record.id)));
  const ids=copied.pokemon.map(row=>row.id);
  assert.deepEqual((await getProgress(host,managed)).team,{revision:0,slots:six()});
  await team(guest,managed,ids,0,404);
  await progress(host,managed,{kind:'team',expectedRevision:0,slots:ids},400);
  await team(host,managed,[ids[0],ids[0]],0,400);
  await team(host,managed,[personal[0].id],0,403);
  const selected=await team(host,managed,ids);
  assert.deepEqual(selected,{revision:1,slots:ids.slice(0,6)});
  await team(host,managed,[ids[0]],0,409);
  assert.equal((await getProgress(host,managed)).collection.length,7);
  const next=await openBattle(host,managed);
  await next.command(register(ids[6]),409);
  await next.command(register(ids[0]));
  await next.command(foe);
  await team(host,managed,[ids[1],ids[0]],1);
  await next.command(start,409);
  await next.command({action:'remove-setup',actorId:ids[0]});
  await next.command(register(ids[0]));
  const competing=await openBattle(host,managed);
  await competing.command(register(ids[0]));
  await competing.command(foe);
  const launches=await Promise.all([next,competing].map(battle=>
    post(host,battle.path,{expectedVersion:battle.saved.version,command:start})));
  assert.deepEqual(launches.map(entry=>entry.status).sort(),[200,409]);
  const live=launches[0].status===200?next:competing;
  const blocked=live===next?competing:next;
  const active=await expect(host.request(live.path),200,'Read live battle');
  assert.equal(active.state.modelVersion,2);
  assert(active.state.combatants.every(actor=>actor.kind==='pokemon'));
  await team(host,managed,[ids[1]],2,409);
  await expect(host.request(live.path,'PATCH',{expectedVersion:active.version,action:'pause'}),200,'Pause retains reservation');
  await blocked.command(start,409);
  await expect(host.request(live.path,'PATCH',{expectedVersion:active.version+1,action:'terminate'}),200,'Release after termination');
  await blocked.command(start);
  await blocked.patch('terminate');
  await legacy.command(register(ids[6]));
  await legacy.command(foe);
  await legacy.command(start);
  await legacy.patch('terminate');
  const personalAgain=await database.select().from(pokemon).where(eq(pokemon.characterId,source.id));
  assert.deepEqual(personalAgain.sort((a,b)=>a.id.localeCompare(b.id)),personal.sort((a,b)=>a.id.localeCompare(b.id)));

  const fresh=await createCampaign(host,{characterImportPolicy:'fresh_start'});
  const liveBeforeOptIn=await openBattle(host,fresh);
  const empty=await character(host,fresh,{mode:'new',name:'Fresh seat'});
  await policy(host,fresh,{starters:['charmander']});
  await progress(host,fresh,{kind:'starter',speciesId:'squirtle'},403);
  const starter=await progress(host,fresh,{kind:'starter',speciesId:'charmander'},201);
  await progress(host,fresh,{kind:'starter',speciesId:'charmander'},409);
  assert.equal((await getProgress(host,fresh)).team.slots[0],starter.id);
  await team(host,fresh,[ids[0]],1,403);
  await liveBeforeOptIn.command(register(starter.id));
  await liveBeforeOptIn.command(foe);
  await liveBeforeOptIn.command(start);
  await liveBeforeOptIn.patch('terminate');
  assert.equal((await database.select().from(campaignPokemon).where(eq(campaignPokemon.characterId,empty.character.id))).length,1);

  const restricted=await createCampaign(host,{characterImportPolicy:'restricted'});
  await policy(host,restricted,{},400);
  await policy(host,restricted,{restrictedImport:{allowedSpecies:['charmander','squirtle'],maximumLevel:4,maximumPokemon:2}});
  await expect(post(host,restricted+'/character',{mode:'import',sourceCharacterId:source.id}),403,'Restricted roster size');
  await policy(host,restricted,{restrictedImport:{allowedSpecies:['charmander','squirtle'],maximumLevel:4,maximumPokemon:7}},200,1);
  assert.equal((await character(host,restricted,{mode:'import',sourceCharacterId:source.id})).pokemon.length,7);

  const approval=await createCampaign(host,{characterImportPolicy:'dm_approval'},true);
  await policy(host,approval,{starters:['charmander']});
  await admit(host,guest,approval);
  await policy(guest,approval,{},403,1);
  const requestBody={mode:'import',sourceCharacterId:guestSource.id};
  const pending=await expect(post(guest,approval+'/character',requestBody),202,'Submit import');
  assert.deepEqual(await expect(post(guest,approval+'/character',requestBody),202,'Replay pending request'),pending);
  const requestId=pending.pendingImport.id;
  await progress(guest,approval,{kind:'approve-import',requestId},403);
  await progress(host,approval,{kind:'approve-import',requestId});
  await progress(host,approval,{kind:'approve-import',requestId},409);
  const received=await expect(guest.request(approval+'/character'),200,'Guest campaign copy');
  assert.equal(received.pokemon.length,1);
  assert.equal((await getProgress(host,approval)).collection.length,0);
  await team(guest,approval,[received.pokemon[0].id]);
  await expect(guest.request(approval+'/leave','DELETE'),204,'Leave campaign');
  await getProgress(host,approval);
  await expect(guest.request(approval+'/progression'),404,'Inactive membership');
  await admit(host,guest,approval);
  assert.equal((await getProgress(guest,approval)).team.slots[0],received.pokemon[0].id);
  assert.equal((await database.execute(sql`select count(*) as n from encounter_progression_roster where reserved`)).rows[0].n,'0');
  console.log('RF.4B ownership, onboarding, six slots, stale selection, concurrent launches and retained ownership passed.');
}
main(async context=>{
  await ownership(context);
  console.log(checks+' authenticated RF.4 assertions passed.');
},'rf4b').catch(error=>{console.error(error);process.exitCode=1;});
