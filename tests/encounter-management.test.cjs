const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
const {removalBlock}=require('../src/lib/gm-center.ts');
const {creationBlock,createdEncounterHref,isAmbiguousCreationStatus}=require('../src/lib/encounter-management.ts');
const id='12000000-0000-4000-8000-000000000001', campaign='campaign-1';
assert.equal(createdEncounterHref(campaign,{id,campaignId:campaign,status:'setup'}),'/campaigns/'+campaign+'/battle?encounter='+id);
assert.equal(createdEncounterHref(campaign,{id,campaignId:'another',status:'setup'}),undefined);
assert.equal(createdEncounterHref(campaign,{id,campaignId:campaign,status:'active'}),undefined);
assert.match(creationBlock(false,true),/active/);
assert.match(creationBlock(true,false),/role/);
assert.equal(creationBlock(true,true),undefined);
assert.equal(isAmbiguousCreationStatus(409),false);
assert.equal(isAmbiguousCreationStatus(408),true);
assert.equal(isAmbiguousCreationStatus(500),true);

const {getTableName}=require('drizzle-orm');
const {PgDialect}=require('drizzle-orm/pg-core');
const dialect=new PgDialect();
const lookups=[];
let patches=[];
let inserts=[];
let completions=[];
let status='active';
const {createEncounter}=require('../src/engine/core/encounter.ts');
const {createRulesetSnapshot}=require('../src/engine/core/rules.ts');
const legacy=(id,campaignId,kind)=>({...createEncounter(id,kind,createRulesetSnapshot(),17),campaignId});
let row={id,campaignId:campaign,status:'setup',version:2,createdBy:'owner',archivedAt:null,archivedBy:null,updatedAt:new Date(),state:{...legacy(id,campaign,'wild'),version:2},lobby:{owners:{a:'m',b:'m',c:'n'},ready:{m:true}}};
let transactionTail=Promise.resolve();
const db={
 select(){return {
  from(table){this.table=getTableName(table);return this;},
  where(clause){const query=dialect.sqlToQuery(clause);this.sql=query.sql;this.params=query.params;lookups.push(this.params);return this;},
  innerJoin(){return this;},groupBy(){this.aggregate=true;return this;},
  orderBy(){return this;},limit(){return this;},offset(){return this;},for(){return this;},
  then(resolve){
   const value=this.table==='campaigns'?[]:this.table==='campaign_characters'?[{total:2}]:this.aggregate?[{status:'setup',total:50},{status:'active',total:2},{status:'paused',total:1},{status:'completed',total:81}]:
    (this.sql.includes('is not null')&&!row.archivedAt)||(this.sql.includes('is null')&&row.archivedAt)||this.params.every(param=>param!==campaign&&param!=='setup')||this.params.includes('cross-campaign')?[]:[row];
   return Promise.resolve(value).then(resolve);
  },
 };},
 update(){return {set(values){patches.push(values);return {where(){return {returning:async()=>{row={...row,...values};return [row];}};}};}};},
 insert(table){return {values(values){inserts.push({table:getTableName(table),values});return {returning:async()=>[values]};}};},
 transaction(handler){const result=transactionTail.then(()=>handler(db));transactionTail=result.catch(()=>{});return result;},
};
const resolve=Module._resolveFilename;
const load=Module._load;
let signedIn='owner';
Module._resolveFilename=function(request,...args){return resolve.call(this,request.startsWith('@/')?path.join(__dirname,'../src',request.slice(2)):request,...args);};
Module._load=function(request,...args){
 if(request==='@/db')return {db};
 if(request==='next-auth/next')return {getServerSession:async()=>signedIn?{user:{id:signedIn}}:null};
 if(request==='./auth')return {authOptions:{}};
 if(request==='./persistent-history')return {recordCompletion:async(_tx,record)=>{if(record.status==='completed')completions.push(record.id);}};
 if(request==='./campaign-permissions')return {requireCampaignMember:async(user,campaignId)=>{
  if(user==='outsider')throw new ApiError(404,'Campaign not found');
  return {campaign:{id:campaignId,status,name:'Campaign',playMode:'multiplayer',dmMode:'human',settings:{difficulty:'normal',defaultActivePokemonLimit:1}},membership:{isPlayer:true},user};
 },campaignPermissions:({user})=>({owner:user==='owner',dm:user==='gm',player:user==='player',createEncounter:user==='owner'||user==='gm'})};
 return load.call(this,request,...args);
};
const {ApiError}=require('../src/lib/game-api.ts');
const service=require('../src/services/persistent-encounters.ts');
const combat=require('../src/services/persistent-combat.ts');
const endpoint=require('../src/pages/api/campaigns/[id]/encounters/[encounterId].ts').default;
Module._load=load;
Module._resolveFilename=resolve;
async function verify(){
 const apiCampaign='12000000-0000-4000-8000-000000000099';
 async function call(method,body,headers={}){
  const response={setHeader(){},status(code){this.code=code;return this;},json(value){this.value=value;}};
  await endpoint({method,body,query:{id:apiCampaign,encounterId:id},headers:{'content-type':'application/json',...headers}},response);
  return response;
 }
 const valid={action:'archive',expectedVersion:2,expectedUpdatedAt:row.updatedAt.toISOString()};
 signedIn=null;
 assert.equal((await call('PATCH',valid)).code,401);
 signedIn='owner';
 assert.equal((await call('PATCH',valid,{'sec-fetch-site':'cross-site'})).code,403);
 assert.equal((await call('DELETE',valid)).code,405);
 for(const forged of [{actor:'gm'},{owned:true},{status:'completed'},{campaignId:apiCampaign}]){
  assert.equal((await call('PATCH',{...valid,...forged})).code,400);
 }
 const ownerView=await service.encounterOverview('owner',campaign,0,true);
 const gmView=await service.encounterOverview('gm',campaign,0,true);
 assert.equal(ownerView.trainerCount,2);
 assert.equal(ownerView.encounters[0].owned,true);
 assert.equal(gmView.encounters[0].owned,false);
 assert.equal(removalBlock(ownerView.encounters[0]),null);
 assert.equal(removalBlock({...ownerView.encounters[0],status:'completed'}),null);
 assert.match(removalBlock({...ownerView.encounters[0],status:'active'}),/in-progress/);
 assert.match(removalBlock({...ownerView.encounters[0],status:'unknown',archiveEligible:false}),/could not be verified/);
 assert.match(removalBlock(gmView.encounters[0]),/requires encounter ownership/);
 await assert.rejects(service.encounterOverview('player',campaign,0,true),e=>e.status===403);
 await assert.rejects(service.getPersistentEncounter('player',campaign,id,true),e=>e.status===403);
 assert.equal(patches.length,0);
 assert.deepEqual((await service.encounterOverview('player',campaign,0)).counts,{preparing:50,ongoing:3,completed:81});
 const visible=(await service.encounterOverview('gm',campaign,0)).encounters[0];
 assert.equal(visible.canManage,true);
 assert.deepEqual(visible.readiness,{ready:1,total:2});
 assert.equal(visible.createdBy,undefined);
 assert.equal((await service.encounterOverview('player',campaign,0)).encounters[0].canManage,false);
 await assert.rejects(service.encounterOverview('outsider',campaign,0),e=>e.status===404);
 await assert.rejects(service.createPersistentEncounter('player',campaign,'wild'),e=>e.status===403);
 status='paused';
 await assert.rejects(service.createPersistentEncounter('owner',campaign,'wild'),e=>e.status===409);
 status='active';
 const originalLobby=row.lobby;
 row={...row,lobby:null};
 for(const state of ['paused','completed','active']){
  status=state;
  const readable=await service.getPersistentEncounter('owner',campaign,id);
  assert.equal(readable.id,id);
  assert.equal(readable.lobby,null);
 }
 await assert.rejects(combat.executePersistentCombat('owner',campaign,id,row.version,{action:'start'}),e=>e.status===409&&/multiplayer preparation/.test(e.message));
 await assert.rejects(service.changePersistentEncounter('owner',campaign,id,'terminate',row.version),e=>e.status===409&&/multiplayer preparation/.test(e.message));
 assert.equal(patches.length,0);
 row={...row,lobby:originalLobby};
 const legacyState=row.state;
 for(const state of [{...legacyState,modelVersion:2},{...legacyState,modelVersion:'2'},{...legacyState,modelVersion:3},{...legacyState,pendingReplacements:[]}]){
  row={...row,state};
  const unavailable=e=>e.status===409&&/combat snapshot/.test(e.message);
  await assert.rejects(service.getPersistentEncounter('owner',campaign,id),unavailable);
  await assert.rejects(combat.executePersistentCombat('owner',campaign,id,row.version,{action:'start'}),unavailable);
  await assert.rejects(service.changePersistentEncounter('owner',campaign,id,'terminate',row.version),unavailable);
  await assert.rejects(service.setPersistentEncounterArchived('owner',campaign,id,true,row.version,row.updatedAt.toISOString()),unavailable);
 }
 row={...row,state:legacyState};
 assert.equal(patches.length,0);
 const first=await service.createPersistentEncounter('owner',campaign,'wild');
 assert.equal(first.state.modelVersion,2);
 assert.equal(first.state.version,0);
 assert.equal(first.state.rules.trainerParticipation,false);
 assert.deepEqual(first.lobby,{owners:{},ready:{}});
 const second=await service.createPersistentEncounter('gm',campaign,'wild');
 assert.notEqual(first.id,second.id);
 assert.equal(second.state.modelVersion,2);
 assert.deepEqual(inserts.filter(insert=>insert.table==='campaign_encounter_events')
  .map(insert=>insert.values.details),[{modelVersion:2},{modelVersion:2}]);
 assert.ok(createdEncounterHref(campaign,second));
 assert.equal(inserts.filter(insert=>insert.table==='campaign_encounters').length,2);
 await assert.rejects(service.changePersistentEncounter('player',campaign,id,'terminate',2),e=>e.status===403);
 await assert.rejects(service.changePersistentEncounter('gm','cross-campaign',id,'terminate',2),e=>e.status===404);
 await assert.rejects(service.changePersistentEncounter('gm',campaign,id,'terminate',1),e=>e.status===409);
 assert.equal(patches.length,0);
 await service.changePersistentEncounter('gm',campaign,id,'terminate',2);
 assert.equal(row.status,'completed');
 assert.equal(row.state.result.kind,'terminated');
 assert.deepEqual(completions,[id]);
 await assert.rejects(service.changePersistentEncounter('owner',campaign,id,'terminate',2),e=>e.status===409);
 assert.deepEqual(completions,[id]);
 assert.ok(lookups.some(params=>params.includes(campaign)&&params.includes(id)));
 const archive=(desired,user='owner',scope=campaign,version=row.version,stamp=row.updatedAt.toISOString())=>service.setPersistentEncounterArchived(user,scope,id,desired,version,stamp);
 for(const lifecycle of ['setup','completed','cancelled']){
  const status=lifecycle==='setup'?'setup':'completed';
  row={...row,status,archivedAt:null,archivedBy:null,state:{...row.state,status,result:lifecycle==='cancelled'?{kind:'terminated',winner:null}:undefined,initiative:[]}};
  const before=structuredClone(row.state), lobby=structuredClone(row.lobby), stamp=row.updatedAt.toISOString();
  const writeCount=patches.length;
  await assert.rejects(archive(true,'gm'),e=>e.status===403);
  await assert.rejects(archive(true,'outsider'),e=>e.status===404);
  await assert.rejects(archive(true,'owner','cross-campaign'),e=>e.status===404);
  await assert.rejects(archive(true,'owner',campaign,row.version-1),e=>e.status===409);
  assert.ok((await archive(true)).archivedAt);
  assert.equal((await archive(true,'owner',campaign,row.version-1)).id,id);
  assert.equal(patches.length,writeCount+1);
  assert.deepEqual(Object.keys(patches.at(-1)).sort(),['archivedAt','archivedBy','updatedAt']);
  assert.equal(row.archivedBy,'owner');
  assert.equal((await service.listPersistentEncounters('owner',campaign)).length,0);
  assert.equal((await service.encounterOverview('owner',campaign,0,true,true)).encounters[0].id,id);
  assert.equal((await service.getPersistentEncounter('owner',campaign,id)).archivedAt,row.archivedAt);
  await assert.rejects(service.changePersistentEncounter('owner',campaign,id,'terminate',row.version),e=>e.status===409);
  for(const action of ['start','ready','register','configure','map','place','ai','attack']){
   await assert.rejects(combat.executePersistentCombat('owner',campaign,id,row.version,{action}),e=>e.status===409);
  }
  await assert.rejects(archive(false,'owner',campaign,row.version,stamp),e=>e.status===409);
  assert.equal((await archive(false)).archivedAt,null);
  assert.equal((await archive(false)).id,id);
  assert.equal(row.archivedBy,null);
  assert.deepEqual(row.state,before);
  assert.deepEqual(row.lobby,lobby);
  assert.equal(patches.length,writeCount+2);
  await assert.rejects(archive(true,'owner',campaign,row.version,stamp),e=>e.status===409);
 }
 for(const status of ['active','paused','finalizing','unknown']){
  row={...row,status,state:{...row.state,status}};
  await assert.rejects(archive(true),e=>e.status===409);
 }
 row={...row,status:'setup',createdBy:null,state:{...row.state,status:'setup'}};
 await assert.rejects(archive(true),e=>e.status===403);
 row={...row,createdBy:'owner'};
 const racing=await Promise.allSettled([archive(true),combat.executePersistentCombat('owner',campaign,id,row.version,{action:'start'})]);
 assert.equal(racing[0].status,'fulfilled');
 assert.equal(racing[1].reason.status,409);
 assert.equal(row.status,'setup');
 assert.deepEqual(completions,[id]);
 assert.equal(inserts.filter(row=>row.table==='campaign_encounter_events').length,3);
 console.log('Encounter identity, counts, role gates, creation lifecycle, cross-campaign and stale rejection, and one completion passed');
}
verify().catch(error=>{console.error(error);process.exitCode=1});
