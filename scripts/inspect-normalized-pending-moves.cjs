// Read-only validator and focused catalog query for Codex. Does not register moves.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),load=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const spec=load('docs/implementation/normalized-pending-moves.json'),audit=load('docs/implementation/move-capability-audit.json'),source=load('public/data/move_list.json');
const {registry}=require('./move-sandbox.cjs'),{getMovePlan}=require('../src/engine/core/moves/MoveManager.ts');
const hash=o=>crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex');
assert.equal(spec.schemaVersion,1);
assert.equal(spec.moves.length,spec.snapshot.pending);
assert.equal(new Set(spec.moves.map(m=>m.id)).size,spec.moves.length);
const auditById=new Map(audit.catalog.map(m=>[m.id,m])),sourceByName=new Map(source.map(m=>[m.name,m])),byId=new Map(spec.moves.map(m=>[m.id,m]));
const pending=audit.catalog.filter(m=>m.path==='pending');
const absent=pending.filter(m=>!byId.has(m.id));
assert.equal(absent.length,0,'Current pending moves not covered: '+absent.map(m=>m.id).join(', '));
let scaled=0;const cap={},routes={};
function walk(v,m,raw){
 if(Array.isArray(v)){for(const x of v)walk(x,m,raw);return}
 if(!v||typeof v!=='object')return;
 if('op' in v)assert(typeof v.op==='string'&&v.op.length,m.id+' invalid operation');
 assert(!('scale' in v),m.id+' unresolved standard scaling');
 if('diceByLevel' in v){
  scaled++;
  assert.deepEqual(Object.keys(v.diceByLevel).map(Number),[1,5,10,17],m.id+' level bands');
  for(const d of Object.values(v.diceByLevel))assert(/^\d+d\d+$/.test(d),m.id+' invalid dice');
  if(v.dice){
   assert.equal(v.diceByLevel[1],v.dice,m.id+' base dice');
   const higher=(raw.higher_levels??'').replace(/\s+/g,' ');
   for(const n of [5,10,17])assert.equal(v.diceByLevel[n],higher.match(new RegExp('(\\d+d\\d+)\\s+at\\s+level\\s+'+n+'\\b','i'))?.[1],m.id+' tier '+n);
  }
 }
 for(const x of Object.values(v))walk(x,m,raw);
}
for(const m of spec.moves){
 const a=auditById.get(m.id),raw=sourceByName.get(m.name),r=registry.getMove(m.id);
 assert(a&&raw&&r,m.id+' missing source/registry/audit');
 assert.equal(hash(raw),m.source.sha256,m.id+' source changed');assert.equal(a.sourceHash,m.source.sha256,m.id+' audit hash changed');assert.deepEqual(m.source.raw,raw,m.id+' raw source changed');
 assert.equal(m.name,r.name);if(a.path==='pending')assert.equal(m.starterPriority,a.starterPriority);
 for(const k of ['actionKind','timing','pp','movePower','powerMode','typing','concentration'])assert.deepEqual(m.activation[k],r[k],m.id+' '+k);
 assert.equal(m.activation.durationText,r.duration);
 assert.equal(m.engineStatus,'unsupported','Snapshot status must not be rewritten as implementation evidence');
 assert.equal(getMovePlan(m.id).kind==='unsupported',a.path==='pending',m.id+' live plan/audit mismatch');
 assert(spec.routeDefinitions[m.route],m.id+' route');assert(typeof m.target.mode==='string',m.id+' target');
 assert(Array.isArray(m.steps)&&m.steps.length&&m.steps.every(s=>typeof s.op==='string'),m.id+' missing steps');
 assert(Array.isArray(m.reviewNotes)&&m.reviewNotes.every(x=>typeof x==='string'&&x.length),m.id+' review notes');
 assert.equal(m.normalizationStatus,m.reviewNotes.length?'review-required':'structured-draft');
 assert(Array.isArray(m.requiredCapabilities)&&m.requiredCapabilities.length&&new Set(m.requiredCapabilities).size===m.requiredCapabilities.length,m.id+' capabilities');
 assert(m.acceptanceChecks.includes('source-parity')&&m.acceptanceChecks.includes('deterministic-replay'));
 routes[m.route]=(routes[m.route]??0)+1;
 for(const c of m.requiredCapabilities)(cap[c]??=[]).push(m.id);
 walk(m.steps,m,raw);
}
for(const [c,ids] of Object.entries(cap))assert.deepEqual(spec.capabilityIndex[c],ids,c+' index');
assert.deepEqual(Object.keys(cap).sort(),Object.keys(spec.capabilityIndex).sort());
for(const [k,n] of Object.entries(spec.counts.byRoute))assert.equal(routes[k]??0,n);
assert.equal(spec.counts.reviewRequired,spec.moves.filter(m=>m.reviewNotes.length).length);
assert.equal(spec.counts.structuredDraft,spec.moves.filter(m=>!m.reviewNotes.length).length);
assert.equal(spec.snapshot.starterPending,spec.moves.filter(m=>m.starterPriority).length);
const live=spec.moves.filter(m=>auditById.get(m.id).path==='pending');
const args=process.argv.slice(2),flag=args[0],value=args[1];
const brief=m=>({id:m.id,name:m.name,starterPriority:m.starterPriority,route:m.route,normalizationStatus:m.normalizationStatus,requiredCapabilities:m.requiredCapabilities,reviewNotes:m.reviewNotes});
if(flag==='--move'){
 assert(value&&byId.has(value),'Unknown move ID: '+value);
 console.log(JSON.stringify({...byId.get(value),currentEngineStatus:getMovePlan(value).kind},null,2));
}else if(flag==='--capability'||flag==='--route'){
 assert(value,'Supply a capability or route');
 const result=live.filter(m=>flag==='--capability'?m.requiredCapabilities.includes(value):m.route===value);
 console.log(JSON.stringify(result.map(brief),null,2));
}else if(flag==='--starter'){
 console.log(JSON.stringify(live.filter(m=>m.starterPriority).map(brief),null,2));
}else{
 assert(!flag||flag==='--summary','Use --summary, --move ID, --capability ID, --route ROUTE or --starter');
 const grouped=Object.fromEntries(Object.entries(spec.capabilityIndex).map(([c,ids])=>[c,ids.filter(id=>auditById.get(id).path==='pending').length]).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]));
 console.log(JSON.stringify({validation:'PASS',snapshotMoves:spec.moves.length,currentPending:live.length,implementedSinceSnapshot:spec.moves.length-live.length,sourceHashesVerified:spec.moves.length,diceScalingObjectsChecked:scaled,reviewRequired:live.filter(m=>m.reviewNotes.length).length,structuredDrafts:live.filter(m=>!m.reviewNotes.length).length,starterPending:live.filter(m=>m.starterPriority).length,byRoute:spec.counts.byRoute,topCapabilities:Object.entries(grouped).slice(0,15)},null,2));
}
