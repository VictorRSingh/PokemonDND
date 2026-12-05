const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {eq}=require('drizzle-orm');
const {main}=require('./invitation-dev-login.integration.cjs');
main(async({host,guest,database})=>{
 const {campaignPokemon}=require('../src/db/schema/campaigns.ts');
 const expect=async(p,status)=>{const r=await p;assert.equal(r.status,status,JSON.stringify(r.data));return r.data};
 const post=(client,url,body)=>client.request(url,'POST',body);
 async function run(multiplayer){
  const {campaign}=await expect(post(host,'/api/campaigns',{name:'Lobby fixture',playMode:multiplayer?'multiplayer':'solo',dmMode:'automated',ownerIsPlayer:true,settings:{allowLateJoin:false,maxPlayers:multiplayer?4:1}}),201);
  const base='/api/campaigns/'+campaign.id;
  const read=(client=host)=>expect(client.request(base+'/lobby'),200);
  const cmd=(client,revision,command,status=200)=>expect(post(client,base+'/lobby',{commandId:randomUUID(),expectedRevision:revision,command}),status);
  const begin=(client,revision,definitionId,status=200)=>expect(post(client,base+'/lifecycle',{commandId:randomUUID(),expectedRevision:revision,command:{kind:'begin',definitionId,lobby:true}}),status);
  async function roster(client){
   const {character}=await expect(post(client,base+'/character',{mode:'new',name:'Fixture container'}),201);
   const [pokemon]=await database.insert(campaignPokemon).values({characterId:character.id,name:'Charmander',number:4,data:{level:5,hit_points:30,current_hit_points:30,selected_moves:['Scratch'],armor_class:13}}).returning();
   return pokemon;
  }
  await expect(guest.request(base+'/lobby'),404);
  let invite;if(multiplayer){invite=(await expect(post(host,base+'/invitations',{hours:1,maxUses:2}),201));await expect(post(guest,'/api/campaigns/join',{code:invite.code}),200);}
  const own=await roster(host),other=multiplayer?await roster(guest):null;
  const published=await expect(post(host,base+'/adventure/definitions',{commandId:randomUUID(),expectedRevision:0,template:'bellwater-world'}),201);
  const definitionId=published.definitionId;
  let l=await read();assert.equal(l.open,true);assert.equal(l.canStart,false);
  if(multiplayer)await cmd(guest,l.revision,{kind:'configure',definitionId},403);
  await begin(host,l.revision,definitionId,409);
  await cmd(host,l.revision,{kind:'configure',definitionId});l=await read();
  assert.equal(l.definitionTitle,'Bellwater: Marsh Expedition');
  await cmd(host,l.revision,{kind:'ready',definitionId,ids:[own.id,own.id],leader:own.id},409);
  if(multiplayer)await cmd(guest,l.revision,{kind:'ready',definitionId,ids:[own.id],leader:own.id},409);
  const ready={kind:multiplayer?'select':'ready',definitionId,ids:[own.id],leader:own.id};
  const body={commandId:randomUUID(),expectedRevision:l.revision,command:ready};
  const receipt=await expect(post(host,base+'/lobby',body),200);assert.deepEqual(await expect(post(host,base+'/lobby',body),200),receipt);
  l=await read();assert.equal(l.players.find(p=>p.own).ready,!multiplayer);assert.equal(l.canStart,false);assert.deepEqual(l.players.find(p=>p.own).party[0].moves,['Scratch']);
  await cmd(host,body.expectedRevision,{kind:'unready'},409);
  if(multiplayer){
   await begin(host,l.revision,definitionId,409);
   const g=await read(guest);assert.equal(g.players.find(p=>p.host).ready,false);assert.deepEqual(g.players.find(p=>p.host).confirmedSelection,{ids:[own.id],leader:own.id});
   await cmd(guest,g.revision,{kind:'ready',definitionId,ids:[other.id],leader:other.id});l=await read();assert(l.canStart);
   await expect(guest.request(base+'/leave','DELETE'),204);l=await read();assert(!l.canStart);
   await expect(post(guest,'/api/campaigns/join',{code:invite.code}),200);l=await read();assert(!l.players.find(p=>p.name===g.players.find(p=>p.own).name)?.ready);assert(!l.canStart);
   const reconnectRevision=l.revision;
   const concurrent=await Promise.all([
    post(guest,base+'/lobby',{commandId:randomUUID(),expectedRevision:reconnectRevision,command:{kind:'ready',definitionId,ids:[other.id],leader:other.id}}),
    post(guest,base+'/lobby',{commandId:randomUUID(),expectedRevision:reconnectRevision,command:{kind:'ready',definitionId,ids:[other.id],leader:other.id}}),
   ]);
   assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);l=await read();assert(l.canStart);
   await begin(host,reconnectRevision,definitionId,409);
   await begin(guest,l.revision,definitionId,403);
  }
  await cmd(host,l.revision,{kind:'configure',definitionId});l=await read();assert(l.players.filter(p=>p.player).every(p=>!p.ready));assert(!l.canStart);
  await cmd(host,l.revision,{...ready,kind:multiplayer?'select':'ready'});l=await read();
  if(multiplayer){await cmd(guest,l.revision,{kind:'ready',definitionId,ids:[other.id],leader:other.id});l=await read();}
  assert(l.canStart);
  await database.update(campaignPokemon).set({data:{...own.data,current_hit_points:0}}).where(eq(campaignPokemon.id,own.id));
  l=await read();assert(!l.canStart);await begin(host,l.revision,definitionId,409);
  await database.update(campaignPokemon).set({data:own.data}).where(eq(campaignPokemon.id,own.id));
  l=await read();await cmd(host,l.revision,ready);l=await read();assert(l.canStart);
  if(multiplayer){
   const edited={...own.data,selected_moves:['Ember']};
   await database.update(campaignPokemon).set({data:edited}).where(eq(campaignPokemon.id,own.id));
   l=await read();assert(l.players.find(p=>p.own).party.length>0,'still-eligible edited host selection remains visible');assert(!l.players.find(p=>p.own).selectionCurrent);assert(!l.canStart,'eligible but changed host selection requires reconfirmation');await begin(host,l.revision,definitionId,409);
   await cmd(host,l.revision,{kind:'select',definitionId,ids:[own.id],leader:own.id});l=await read();assert(l.players.find(p=>p.own).selectionCurrent);assert(l.canStart,'host reconfirmation restores start eligibility');
   await database.update(campaignPokemon).set({data:own.data}).where(eq(campaignPokemon.id,own.id));l=await read();assert(!l.canStart,'another roster fingerprint change invalidates confirmation');await cmd(host,l.revision,{kind:'select',definitionId,ids:[own.id],leader:own.id});l=await read();assert(l.canStart);
   const starts=await Promise.all([begin(host,l.revision,definitionId).then(()=>200,e=>e.status),begin(host,l.revision,definitionId).then(()=>200,e=>e.status)]);assert.deepEqual(starts.sort(),[200,409],'concurrent starts commit once under campaign serialization');
  }else await begin(host,l.revision,definitionId);
  l=await read();assert(!l.open);assert.deepEqual(l.players.find(p=>p.own).confirmedSelection,{ids:[own.id],leader:own.id});
  const v=await expect(host.request(base+'/adventure'),200);assert.equal(v.world.location,'landing');
  await cmd(host,l.revision,{kind:'unready'},409);
  console.log('Authenticated '+(multiplayer?'co-op':'solo')+' lobby: invitation, ownership, revision, readiness invalidation, replay, start gate and resume PASS.');
 }
 await run(false);await run(true);
},'rf3b').catch(e=>{console.error(e);process.exitCode=1});
