const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const Module=require('node:module');
const path=require('node:path');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
const {outcome,combatContributions,recordedEvents,resultsHref}=require('../src/lib/battle-results.ts');
assert.equal(outcome({kind:'victory',winner:'side-0'}),'victory');
assert.equal(outcome({kind:'victory',winner:'side-1'}),'defeat');
assert.equal(outcome({kind:'victory',winner:'unexpected'}),'unknown');
assert.equal(outcome({kind:'draw',winner:null}),'draw');
assert.equal(outcome({kind:'terminated',winner:null}),'terminated');
assert.equal(outcome(undefined,'active'),'unfinished');
assert.equal(outcome(undefined),'unknown');
assert.match(resultsHref('camp','enc'),/camp\/encounters\/enc\/results$/);
const first={version:2,kind:'attack',details:{command:{actorId:'one'},rolls:[{},{}]}};
const second={version:3,kind:'trainer',details:{command:{actorId:'two'}}};
const third={version:5,kind:'move',details:{command:{actorId:'unknown'}}};
const events=[third,second,first,first,{version:7,kind:'terminate',details:null}];
assert.deepEqual(recordedEvents(events).map(e=>e.version),[2,3,5,7]);
assert.deepEqual([...combatContributions(events,new Set(['one','two']))],[['one',1],['two',1]]);
assert.equal(combatContributions([],new Set(['one'])).size,0);

const {getTableName}=require('drizzle-orm');
const {PgDialect}=require('drizzle-orm/pg-core');
const sql=new PgDialect();
const campaign='12000000-0000-4000-8000-000000000009', id='12000000-0000-4000-8000-000000000010';
const tables={};
const calls=[];
const mockDb={select(){return {
 from(table){this.name=getTableName(table);return this;},
 where(clause){const {params}=sql.sqlToQuery(clause);calls.push([this.name,params]);return this;},
 leftJoin(){return this;},
 orderBy(){return this;},
 limit(value){this.bound=value;return this;},
 offset(value){calls.push([this.name,["page",this.bound,value]]);return this;},
 then(resolve){return Promise.resolve(tables[this.name]??[]).then(resolve);},
};}};
class ApiError extends Error{constructor(status,message){super(message);this.status=status;}}
const originalLoad=Module._load;
const originalResolve=Module._resolveFilename;
Module._resolveFilename=function(request,...args){return originalResolve.call(this,request.startsWith('@/')?path.join(__dirname,'../src',request.slice(2)):request,...args);};
Module._load=function(request,...args){
 if(request==='@/db')return {db:mockDb};
 if(request==='@/services/campaign-permissions')return {campaignPermissions:()=>({player:true,owner:false,dm:false}),requireCampaignMember:async(user,campaignId)=>{
  if(user!=='member')throw new ApiError(403,'Permission required');
  assert.equal(campaignId,campaign);return {campaign:{name:'Fixture'}};
 }};
 if(request==='@/lib/game-api')return {ApiError,gameApi:(methods,handler)=>{
  assert.deepEqual(methods,['GET']);return handler;
 }};
 return originalLoad.call(this,request,...args);
};
const handler=require('../src/pages/api/campaigns/[id]/history.ts').default;
Module._load=originalLoad;
Module._resolveFilename=originalResolve;
async function check(){
 const res={status(){return this;},json(data){this.data=data;}};
 const req={query:{id:campaign,entry:id}};
 await assert.rejects(handler(req,res,'other'),error=>error.status===403);
 assert.equal(calls.length,0);
 await assert.rejects(handler(req,res,'member'),error=>error.status===404);
 assert.deepEqual(calls.map(call=>call[1]),[[campaign,id],[campaign,id]]);
 tables.campaign_encounters=[{id,status:'active'}];
 await assert.rejects(handler(req,res,'member'),error=>error.status===409);
 const {createEncounter}=require('../src/engine/core/encounter.ts');
 const {createRulesetSnapshot}=require('../src/engine/core/rules.ts');
 const state={...createEncounter(id,'wild',createRulesetSnapshot(),17),campaignId:campaign,status:'completed',version:2};
 tables.campaign_encounters=[{id,campaignId:campaign,status:'completed',version:2,state,lobby:null}];
 tables.campaign_encounter_events=[first];
 await handler(req,res,'member');
 assert.equal(res.data.state.rngState,undefined);
 assert.equal(res.data.events[0].details.command.actorId,'one');
 assert.equal(res.data.events[0].details.rolls.length,2);
 assert.deepEqual(calls.at(-1),['campaign_encounter_events',[id]]);
 tables.campaign_encounter_history=Array.from({length:21},(_,i)=>({id:String(i)}));
 await handler({query:{id:campaign,page:'2',q:'Wild',filter:'defeat'}},res,'member');
 assert.equal(res.data.rows.length,20);
 assert.equal(res.data.hasMore,true);
 assert.deepEqual(calls.at(-1),['campaign_encounter_history',['page',21,40]]);
 assert.deepEqual(calls.at(-2)[1],[campaign,'defeat','Wild']);
 console.log('Journal pagination, search and outcome query parameters passed');
 console.log('Outcome mapping, event deduplication, read-only archive, membership, campaign scoping and unfinished rejection passed');
}
check().catch(error=>{console.error(error);process.exitCode=1});
