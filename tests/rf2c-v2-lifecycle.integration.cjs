const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { eq, sql } = require('drizzle-orm');
const { main } = require('./invitation-dev-login.integration.cjs');

const point = (x, y = 0) => ({x, y, elevation:0});
const current = encounter => encounter.state.initiative[encounter.state.turn?.slotIndex]?.id;
const actor = (encounter, id) => encounter.state.combatants.find(candidate => candidate.id === id);
const register = (pokemonId, reserve = false) => ({action:'register',side:0,selection:{kind:'roster',pokemonId},reserve});
const generate = {action:'register',side:1,selection:{kind:'species',speciesId:'bulbasaur'}};
const foe = 'generated-1-0';
const start = {action:'start'};
const ready = {action:'ready',ready:true};
const end = actorId => ({action:'end-turn',actorId});
let checks = 0;

async function expect(request, status, label) {
  const response = await request;
  assert.equal(response.status, status, label + (response.data?.error ? ' › ' + response.data.error : ''));
  checks++;
  return response.data;
}

async function campaign(client, playMode, dmMode) {
  const data = await expect(client.request('/api/campaigns','POST',{
    name:'RF.2C '+playMode,playMode,dmMode,ownerIsPlayer:true,settings:{maxPlayers:playMode==='solo'?1:4},
  }),201,'Create '+playMode+' campaign');
  return '/api/campaigns/'+data.campaign.id;
}

async function roster(database, client, base, label, count) {
  const { campaignPokemon } = require('../src/db/schema/campaigns.ts');
  const { character } = await expect(client.request(base+'/character','POST',{mode:'new',name:label}),201,'Create trainer');
  return (await database.insert(campaignPokemon).values(Array.from({length:count}, (_, i) => ({
    characterId:character.id,name:'Charmander',number:4,data:{
      given_name:label+' '+(i+1),level:1,current_level:null,armor_class:11,hit_points:20,current_hit_points:null,selected_moves:['Scratch'],
      stats:Object.fromEntries(['str','dex','con','int','wis','cha'].map(key=>[key,{value:10}])),
    },
  }))).returning({id:campaignPokemon.id})).map(row=>row.id);
}

async function open(client, base) {
  const saved = await expect(client.request(base+'/encounters','POST',{kind:'wild'}),201,'Create default v2 encounter');
  assert.equal(saved.state.modelVersion,2);
  assert.equal(saved.version,0);
  assert.equal(saved.state.rules.trainerParticipation,false);
  assert(!Object.hasOwn(saved.state,'rngState'));
  const encounter = encounterClient(base,saved);
  const opened = await encounter.read(client);
  assert.deepEqual(opened.state,saved.state);
  assert.equal(opened.events[0].details.modelVersion,2);
  return encounter;
}

async function seedLegacy(database, client, base) {
  const { campaigns, campaignEncounters, campaignEncounterEvents } = require('../src/db/schema/campaigns.ts');
  const { createCampaignEncounter } = require('../src/engine/core/campaign-rules.ts');
  const campaignId = base.split('/').at(-1);
  const [campaign] = await database.select().from(campaigns).where(eq(campaigns.id,campaignId));
  const id = randomUUID();
  const state = createCampaignEncounter(campaign,id,'wild',17);
  await database.transaction(async tx => {
    await tx.insert(campaignEncounters).values({id,campaignId,createdBy:campaign.ownerId,status:state.status,version:state.version,state});
    await tx.insert(campaignEncounterEvents).values({encounterId:id,version:0,actorId:campaign.ownerId,kind:'created'});
  });
  const saved = await expect(client.request(base+'/encounters/'+id),200,'Open pre-existing v1 fixture');
  assert(!Object.hasOwn(saved.state,'modelVersion'));
  assert(!Object.hasOwn(saved.state,'rngState'));
  return encounterClient(base,saved);
}

function encounterClient(base,snapshot) {
  let saved = snapshot;
  const path = base+'/encounters/'+saved.id;
  return {
    path,get saved(){return saved;},
    post:(client,command,options = {})=>client.request(path,'POST',{expectedVersion:saved.version,command,...options}),
    async read(client) {
      saved = await expect(client.request(path),200,'Open saved encounter');
      return saved;
    },
    async act(client,command,options = {}) {
      saved = await expect(this.post(client,command,options),200,'Accept '+command.action);
      return saved;
    },
    async patch(client,action) {
      saved = await expect(client.request(path,'PATCH',{expectedVersion:saved.version,action}),200,'Lifecycle '+action);
      return saved;
    },
  };
}

async function history(client,base,saved) {
  const archive = await expect(client.request(base+'/history?entry='+saved.id),200,'Read detailed history');
  const versions = archive.events.map(event=>event.version);
  assert.equal(versions[0],0);
  assert.equal(versions.at(-1),saved.version);
  assert.deepEqual(versions,[...new Set(versions)].sort((a,b)=>a-b));
  if (saved.state.modelVersion===2) assert.equal(versions.length,saved.version+1);
  assert.equal(archive.state.id,saved.id);
  assert.deepEqual(archive.state.result,saved.state.result);
  assert.equal(archive.state.modelVersion,saved.state.modelVersion);
  assert(!Object.hasOwn(archive.state,'rngState'));
  return archive;
}

function initiative(encounter, faces) {
  return encounter.state.combatants.filter(combatant=>combatant.deployment==='active')
    .map(combatant=>combatant.id).sort().map(id=>faces[id]??1);
}

async function soloTest(database,host,guest) {
  const base = await campaign(host,'solo','automated');
  const [lead,other,reserve] = await roster(database,host,base,'Solo trainer',3);
  await expect(guest.request(base+'/encounters','POST',{kind:'wild'}),404,'Non-member cannot create an encounter');
  const legacy = await seedLegacy(database,host,base);
  await legacy.act(host,register(lead));
  await legacy.act(host,generate);
  await legacy.act(host,start);
  assert(legacy.saved.state.combatants.some(combatant=>combatant.kind==='trainer'));
  await legacy.patch(host,'pause');
  const paused = legacy.saved.state;
  assert.deepEqual((await legacy.read(host)).state,paused);
  await legacy.patch(host,'resume');
  await legacy.patch(host,'terminate');
  const old = await history(host,base,legacy.saved);
  assert(old.entry.summary.participants.some(combatant=>combatant.id.startsWith('trainer-')));
  await expect(host.request(legacy.path,'PATCH',{action:'archive',expectedVersion:legacy.saved.version,expectedUpdatedAt:legacy.saved.updatedAt}),200,'Archive v1');
  const legacySnapshot = await legacy.read(host);
  assert(legacySnapshot.archivedAt);

  const storedLegacy = async () => (await database.execute(sql`
    select e.state::text as state, e.lobby::text as lobby, e.archived_at, h.summary::text as summary,
      (select jsonb_agg(to_jsonb(ev) order by ev.version) from campaign_encounter_events ev where ev.encounter_id=e.id) as events
    from campaign_encounters e join campaign_encounter_history h on h.id=e.id where e.id=${legacy.saved.id}
  `)).rows[0];
  const original = await storedLegacy();
  const battle = await open(host,base);
  for (const [id,reserved] of [[lead,false],[other,false],[reserve,true]]) await battle.act(host,register(id,reserved));
  await battle.act(host,generate);
  assert.equal(battle.saved.lobby,null);
  await battle.act(host,{action:'configure',dice:'hybrid'});
  const before = battle.saved.version;
  await expect(battle.post(host,start),202,'Manual initiative prompt');
  assert.equal((await battle.read(host)).version,before);
  await battle.act(host,start,{faces:initiative(battle.saved,{[lead]:20,[other]:15})});
  assert.equal(current(battle.saved),lead);
  assert.equal(battle.saved.state.initiative.length,3);
  await expect(battle.post(host,{action:'deploy',actorId:lead,incomingId:reserve,position:point(0,10)}),409,'Default additional deployment disabled');
  await expect(battle.post(host,{action:'trainer',actorId:lead,targetId:foe,kind:'attack'}),403,'Trainer tactical command denied');
  await expect(battle.post(host,{action:'attack',actorId:other,targetId:foe,moveId:'scratch'}),409,'Wrong turn denied');
  await battle.act(host,{action:'switch',actorId:lead,incomingId:reserve},{faces:[18]});
  assert.equal(actor(battle.saved,reserve).entry.eligibleRound,2);
  assert.equal(battle.saved.state.reactionAvailable[reserve],false);
  assert.equal(current(battle.saved),other);
  await battle.act(host,end(other));
  assert.equal(current(battle.saved),foe);
  await expect(battle.post(host,end(foe)),403,'Manual control of automated enemy denied');
  await battle.act(host,{action:'ai',actorId:foe});
  const same = battle.saved.state;
  assert.deepEqual((await battle.read(host)).state,same);
  await battle.patch(host,'pause');
  await expect(battle.post(host,{action:'ai',actorId:foe}),409,'Paused commands rejected');
  await battle.patch(host,'resume');
  await battle.patch(host,'terminate');
  const completed = await history(host,base,battle.saved);
  assert.equal(completed.entry.summary.modelVersion,2);
  assert.equal(completed.entry.summary.teams[0].trainerName,'Solo trainer');
  assert.deepEqual((await legacy.read(host)).state,legacySnapshot.state);
  assert.deepEqual((await history(host,base,legacy.saved)).entry,old.entry);
  assert.deepEqual(await storedLegacy(),original);
  console.log('Authenticated solo: v1 history/archive preserved; v2 dice, initiative, switching, AI, pause and resume passed.');
  return base;
}

async function multiplayerTest(database,host,guest,origin,browser,solo) {
  const base = await campaign(host,'multiplayer','human');
  const invite = await expect(host.request(base+'/invitations','POST',{hours:1,maxUses:1}),201,'Issue invitation');
  await expect(guest.request('/api/campaigns/join','POST',{code:invite.code}),200,'Redeem invitation');
  const [lead,...hostTeam] = await roster(database,host,base,'Host trainer',6);
  const [guestLead,...guestTeam] = await roster(database,guest,base,'Guest trainer',4);
  const extra=hostTeam[3], hostReserve=hostTeam[4], guestReserve=guestTeam[2];
  const { campaigns, campaignMembers } = require('../src/db/schema/campaigns.ts');
  const campaignId=base.split('/').at(-1);
  const [campaignRow]=await database.select().from(campaigns).where(eq(campaigns.id,campaignId));
  await database.update(campaigns).set({settings:{...campaignRow.settings,allowPlayerEncounterCreation:false}}).where(eq(campaigns.id,campaignId));
  await expect(guest.request(base+'/encounters','POST',{kind:'wild'}),403,'Player creation must respect campaign policy');
  const guestScope=sql`${campaignMembers.campaignId}=${campaignId} and ${campaignMembers.userId}='dev-test-trainer-001'`;
  await database.update(campaignMembers).set({isDm:true}).where(guestScope);
  await open(guest,base);
  await database.update(campaignMembers).set({isDm:false}).where(guestScope);
  await database.update(campaigns).set({settings:campaignRow.settings}).where(eq(campaigns.id,campaignId));
  await open(guest,base);
  for (const modelVersion of [1,2]) {
    await expect(host.request(base+'/encounters','POST',{kind:'wild',modelVersion}),400,'Client model override rejected');
  }
  let battle;
  process.env.NODE_ENV='production';
  try {
    battle=await open(host,base);
  } finally {
    process.env.NODE_ENV='development';
  }
  assert.deepEqual(battle.saved.lobby,{owners:{},ready:{}});
  await expect(host.request(solo+'/encounters/'+battle.saved.id),404,'Cross-campaign ID rejected');
  await expect(battle.post(guest,register(lead)),403,'Cross-owner registration denied');
  await expect(battle.post(guest,start),403,'Player launch denied');
  await expect(battle.post(guest,{action:'encounter-policy',policies:{allowAdditionalDeployment:true}}),403,'Player policy edit denied');
  await expect(battle.post(host,{action:'encounter-policy',policies:{bagAccess:true}}),409,'Bag requires authoritative inventory');
  await battle.act(host,{action:'encounter-policy',policies:{allowAdditionalDeployment:true,spawnCells:{'side-0':[point(0,15)]}}});

  for (const id of [lead,...hostTeam.slice(0,3)]) await battle.act(host,register(id));
  for (const id of [guestLead,...guestTeam.slice(0,2)]) await battle.act(guest,register(id));
  for (const id of [extra,hostReserve]) await battle.act(host,register(id,true));
  await battle.act(guest,register(guestReserve,true));
  await battle.act(host,generate);
  const place = (client, actorId, position) => battle.act(client,{action:'place',actorId,position});
  for (const [i,id] of hostTeam.slice(0,3).entries()) await place(host,id,point(-30,-30+i*5));
  for (const [i,id] of guestTeam.slice(0,2).entries()) await place(guest,id,point(35,35+i*5));
  await place(guest,guestLead,point(0,5));
  await expect(battle.post(guest,{action:'place',actorId:lead,position:point(10)}),403,'Cross-owner setup placement denied');
  await expect(battle.post(host,start),403,'Unready teams block launch');
  const revision=battle.saved.version;
  const race = await Promise.all([battle.post(host,ready),battle.post(guest,ready)]);
  assert.deepEqual(race.map(result=>result.status).sort(),[200,409]);
  await battle.read(host);
  assert.equal(battle.saved.version,revision+1);
  assert.equal(Object.values(battle.saved.lobby.ready).filter(Boolean).length,1);
  await battle.act(race[0].status===200?guest:host,ready);
  assert.equal(Object.values(battle.saved.lobby.ready).filter(Boolean).length,2);
  await battle.act(host,{action:'configure',dice:'physical'});
  const readyToLaunch=battle.saved.version;
  await battle.act(host,start,{faces:initiative(battle.saved,{[lead]:20,[foe]:19,[guestLead]:17})});
  await expect(battle.post(host,start,{expectedVersion:readyToLaunch}),409,'Duplicate launch is stale');
  assert.equal(battle.saved.state.initiative.length,8);
  assert.equal(battle.saved.state.combatants.filter(combatant=>combatant.sideId==='side-0'&&combatant.deployment==='active').length,7);
  assert(battle.saved.state.combatants.every(combatant=>combatant.kind==='pokemon'&&!('trainerId' in combatant)));
  assert(battle.saved.state.initiative.every(slot=>slot.combatantIds.length===1));
  assert.equal(current(battle.saved),lead);
  const move = (actorId, x, y) => ({action:'move',actorId,path:[point(x,y)]});
  await expect(battle.post(guest,move(lead,0,-5),{override:true}),403,'Player cannot spoof override');
  await expect(battle.post(host,{action:'encounter-policy',policies:{allowAdditionalDeployment:false}}),409,'Policies frozen after start');

  await battle.act(host,move(lead,0,-5));
  await battle.act(host,move(lead,0,0));
  const pp = actor(battle.saved,lead).pokemon.learnedMoves[0].pp.remaining;
  await battle.act(host,{action:'attack',actorId:lead,targetId:foe,moveId:'scratch'},{faces:[16,2]});
  assert.equal(actor(battle.saved,lead).pokemon.learnedMoves[0].pp.remaining,pp-1);
  const deploy = (incomingId) => ({action:'deploy',actorId:lead,incomingId,position:point(0,15)});
  await expect(battle.post(host,deploy(extra)),409,'Attack spent the action');
  await battle.act(host,end(lead));
  assert.equal(current(battle.saved),foe);
  const react={...move(foe,10,0),reactions:[{actorId:lead,moveId:'scratch'}],decline:true};
  await expect(battle.post(host,react,{faces:[16,2]}),403,'Reaction adjudication requires explicit override');
  await battle.act(host,react,{override:true,faces:[16,2]});
  assert.equal(battle.saved.state.reactionAvailable[lead],false);
  await battle.act(host,move(foe,5,0));
  const ruling = (actorId,targetId) => ({action:'ruling',actorId,targetId,moveId:'struggle',amount:99,reason:'Disposable lifecycle test'});
  await battle.act(host,ruling(foe,guestLead));
  assert.deepEqual(battle.saved.state.pendingReplacements,[guestLead]);
  const replace = incomingId => ({action:'replace-fainted',outgoingId:guestLead,incomingId});
  await expect(battle.post(host,replace(guestReserve)),403,'Replacement belongs to trainer');
  await expect(battle.post(guest,replace(hostReserve)),409,'Cannot replace with another trainer’s reserve');

  const returning = await browser(origin);
  try {
    await returning.signInAsTestTrainer();
    const recovered=await battle.read(returning);
    assert.deepEqual(recovered.state.pendingReplacements,[guestLead]);
    await battle.act(returning,replace(guestReserve),{faces:[18]});
    assert.deepEqual(battle.saved.state.turn.resources,recovered.state.turn.resources);
    assert.equal(actor(battle.saved,guestReserve).entry.eligibleRound,2);
    assert.equal(battle.saved.state.reactionAvailable[guestReserve],false);
  } finally {
    await returning.close();
  }

  await battle.act(host,end(foe));
  for (let i=0;i<8&&battle.saved.state.round===1;i++) {
    const id=current(battle.saved);
    assert.notEqual(id,guestReserve);
    await battle.act(guestTeam.includes(id)?guest:host,end(id));
  }
  assert.equal(battle.saved.state.round,2);
  assert.equal(current(battle.saved),lead);
  await expect(battle.post(host,deploy(guestReserve)),409,'Cannot deploy another trainer’s Pokémon');
  await battle.act(host,deploy(extra),{faces:[14]});
  assert.equal(battle.saved.state.turn.resources.actionAvailable,false);
  assert.equal(actor(battle.saved,extra).entry.eligibleRound,3);
  await expect(battle.post(host,{action:'switch',actorId:lead,incomingId:hostReserve}),409,'Cannot switch after deploying');
  await battle.act(host,end(lead));
  await battle.act(host,end(foe));
  assert.equal(current(battle.saved),guestReserve);
  assert.equal(battle.saved.state.reactionAvailable[guestReserve],true);
  const tacticalRevision=battle.saved.version;
  const dodge={action:'dodge',actorId:guestReserve};
  const tacticalRace=await Promise.all([battle.post(host,dodge,{override:true}),battle.post(guest,dodge)]);
  assert.deepEqual(tacticalRace.map(result=>result.status).sort(),[200,409]);
  await battle.read(guest);
  assert.equal(battle.saved.version,tacticalRevision+1);
  assert.equal(actor(battle.saved,guestReserve).dodging,true);
  assert.equal(battle.saved.state.turn.resources.actionAvailable,false);
  await battle.act(guest,end(guestReserve));
  await battle.act(host,ruling(current(battle.saved),foe),{override:true});
  assert.deepEqual(battle.saved.state.result,{kind:'victory',winner:'side-0'});
  const archive=await history(guest,base,battle.saved);
  assert.deepEqual(archive.events.find(event=>event.kind==='deploy').details.entries.map(({actorId,eligibleRound})=>[actorId,eligibleRound]),[[extra,3]]);
  assert.equal(archive.entry.summary.teams.length,2);
  assert.equal((await expect(host.request(battle.path+'?preview=gm'),200,'GM preview')).state.modelVersion,2);
  await expect(guest.request(battle.path+'?preview=gm'),403,'Player cannot read GM preview');

  assert.equal((await battle.read(host)).state.modelVersion,2);
  console.log('Authenticated multiplayer: seven allies, readiness race, movement, moves, reaction, reconnect, replacement, deployment, victory and history passed.');
}

main(async ({database,host,guest,origin,browser}) => {
  delete process.env.ENABLE_DEV_V2_COMBAT;
  const { characters, pokemon } = require('../src/db/schema/game.ts');
  const [trainer] = await database.insert(characters).values({userId:'dev-test-trainer-001',name:'Personal trainer fixture'}).returning();
  const [personal] = await database.insert(pokemon).values({characterId:trainer.id,name:'Charmander',number:4,data:{hit_points:17,current_hit_points:14}}).returning();
  const solo=await soloTest(database,host,guest);
  await multiplayerTest(database,host,guest,origin,browser,solo);
  const counts=(await database.execute("select (select count(*) from campaign_pokemon) as roster, (select count(*) from campaign_encounter_history) as history")).rows[0];
  assert.deepEqual(counts,{roster:'13',history:'3'});
  assert.deepEqual((await database.select().from(pokemon).where(eq(pokemon.id,personal.id)))[0],personal);
  assert.deepEqual((await database.select().from(characters).where(eq(characters.id,trainer.id)))[0],trainer);
  console.log(checks+' authenticated HTTP assertions passed. Disposable data retained for backup and restore.');
}).catch(error=>{console.error(error);process.exitCode=1;});
