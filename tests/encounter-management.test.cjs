const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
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
let row={id,campaignId:campaign,status:'setup',version:2,createdBy:'owner',state:{id,campaignId:campaign,status:'setup',version:2,rules:{battlefield:'grid'},kind:'wild',combatants:[]},lobby:{owners:{a:'m',b:'m',c:'n'},ready:{m:true}}};
const db={
 select(){return {
  from(table){this.table=getTableName(table);return this;},
  where(clause){this.params=dialect.sqlToQuery(clause).params;lookups.push(this.params);return this;},
  groupBy(){this.aggregate=true;return this;},
  orderBy(){return this;},limit(){return this;},offset(){return this;},for(){return this;},
  then(resolve){
   const value=this.table==='campaigns'?[]:this.aggregate?[{status:'setup',total:50},{status:'active',total:2},{status:'paused',total:1},{status:'completed',total:81}]:
    this.params.every(param=>param!==campaign&&param!=='setup')||this.params.includes('cross-campaign')?[]:[row];
   return Promise.resolve(value).then(resolve);
  },
 };},
 update(){return {set(values){patches.push(values);return {where(){return {returning:async()=>{row={...row,...values};return [row];}};}};}};},
 insert(table){return {values(values){inserts.push({table:getTableName(table),values});return {returning:async()=>[values]};}};},
 transaction:handler=>handler(db),
};
class ApiError extends Error{constructor(status,message){super(message);this.status=status;}}
const resolve=Module._resolveFilename;
const load=Module._load;
Module._resolveFilename=function(request,...args){return resolve.call(this,request.startsWith('@/')?path.join(__dirname,'../src',request.slice(2)):request,...args);};
Module._load=function(request,...args){
 if(request==='@/db')return {db};
 if(request==='@/lib/game-api')return {ApiError};
 if(request==='./persistent-history')return {recordCompletion:async(_tx,record)=>{if(record.status==='completed')completions.push(record.id);}};
 if(request==='./campaign-permissions')return {requireCampaignMember:async(user,campaignId)=>{
  if(user==='outsider')throw new ApiError(404,'Campaign not found');
  return {campaign:{id:campaignId,status,name:'Campaign',playMode:'multiplayer'},user};
 },campaignPermissions:({user})=>({owner:user==='owner',dm:user==='gm',player:user==='player',createEncounter:user==='owner'||user==='gm'})};
 if(request==='@/engine/core/campaign-rules')return {createCampaignEncounter:(campaign,id,kind)=>({id,campaignId:campaign.id,kind,status:'setup',version:0,rules:{initiative:'shared'}})};
 return load.call(this,request,...args);
};
const service=require('../src/services/persistent-encounters.ts');
Module._load=load;
Module._resolveFilename=resolve;
async function verify(){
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
 const first=await service.createPersistentEncounter('owner',campaign,'wild');
 const second=await service.createPersistentEncounter('gm',campaign,'wild');
 assert.notEqual(first.id,second.id);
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
 console.log('Encounter identity, counts, role gates, creation lifecycle, cross-campaign and stale rejection, and one completion passed');
}
verify().catch(error=>{console.error(error);process.exitCode=1});
