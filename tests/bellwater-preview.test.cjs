const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const resolve=Module._resolveFilename;Module._resolveFilename=function(request,...args){return resolve.call(this,request.startsWith('@/')?path.join(__dirname,'../src',request.slice(2)):request,...args)};
const {initialPreview,movePreview,interactPreview,nearby,points,walkable,fixtureView,closeDialogue,currentArea,maps,resizeParty}=require('../src/lib/bellwater-preview.ts');
const {commandInput}=require('../src/lib/adventure-input.ts');
const {readWorldLocation,writeWorldLocation,worldLocationKey}=require('../src/lib/bellwater-location.ts');
const {randomUUID}=require('node:crypto');
const dirs=['up','down','left','right'];
function approach(s,key){
 const queue=[s],visited=new Set();
 while(queue.length){
  const a=queue.shift(),id=a.position.x+','+a.position.y;
  if(visited.has(id))continue;visited.add(id);
  if(nearby(a)?.key===key)return a;
  for(const d of dirs){const n=movePreview(a,d);if(n.steps>a.steps)queue.push(n);}
 }
 throw Error('Unreachable interaction '+key);
}
const run=(s,key)=>{
 const a=approach(s,key),out=interactPreview(a,randomUUID());
 assert(out.command);assert(commandInput.safeParse(out.command).success);
 assert.equal(out.command.expectedRevision,a.revision);
 assert.equal(out.state.revision,a.revision+1);return out;
};
let s=initialPreview();
assert.equal(interactPreview(s,randomUUID()).command,null);
assert.equal(walkable('landing',6,5),false);
assert.equal(walkable('landing',11,3),false);
assert.equal(walkable('landing',6,10),true);
assert.equal(walkable('landing',0,8),false);
let moved=movePreview(s,'up');
assert.equal(moved.steps,1);assert.deepEqual(moved.followers[0],s.position);
s=run(s,'ask').state;assert(s.asked);assert(s.dialogue);assert.equal(movePreview(s,'down').steps,s.steps);s=closeDialogue(s);
s=run(s,'east').state;assert.equal(s.location,'causeway');
s=closeDialogue(run(s,'survey').state);
s=run(s,'north').state;assert.equal(s.location,'tower');
s=run(s,'south').state;assert.equal(s.location,'causeway');
s=run(s,'west').state;assert.equal(s.location,'landing');
s=run(s,'east').state;s=run(s,'north').state;
const encounter=run(s,'gate');assert(encounter.state.gate);
assert.equal(encounter.command.command.kind,'discover-encounter');
assert.equal(movePreview(encounter.state,'down').steps,encounter.state.steps);
assert.equal(interactPreview(encounter.state,randomUUID()).command,null);
assert.equal(fixtureView(encounter.state).next.state,'discovered');
assert.deepEqual(new Set(encounter.state.visited),new Set(Object.keys(points)));
console.log('Bellwater preview: all map transitions, collision, party following, interaction envelopes, story discovery, and encounter input lock PASS.');

const visit=(s,key)=>{const a=approach(s,key),out=interactPreview(a,randomUUID());assert.equal(out.command,null);assert.equal(out.state.revision,a.revision);return out.state;};
let town=initialPreview();
town=visit(town,'clinic-door');assert.equal(currentArea(town),'clinic');assert.equal(town.location,'landing');
town=visit(town,'nurse');assert.equal(town.dialogue.service,'healing');town=closeDialogue(town);
town=visit(town,'exit-clinic');assert.equal(currentArea(town),'landing');
town=visit(town,'market-door');assert.equal(currentArea(town),'market');
town=visit(town,'merchant');assert.equal(town.dialogue.service,'market');town=closeDialogue(town);
town=visit(town,'exit-market');assert.equal(currentArea(town),'landing');
assert.equal(resizeParty(town,6).followers.length,5);
assert.equal(resizeParty(town,1).followers.length,0);
const storageMap=new Map(),storage={getItem:key=>storageMap.get(key)??null,setItem:(key,value)=>storageMap.set(key,value)};
const storageKey=worldLocationKey('campaign-a','run-a','visit-a','landing');
const walked=movePreview(movePreview(initialPreview(),'right'),'right');
writeWorldLocation(storage,storageKey,walked);
const afterReload=readWorldLocation(storage,storageKey,initialPreview());
assert.deepEqual([afterReload.location,currentArea(afterReload),afterReload.position.x,afterReload.position.y],['landing','landing',15,12]);
assert.deepEqual(readWorldLocation(storage,storageKey,initialPreview()).position,afterReload.position,'Reload restoration is deterministic');
const interior={...town,area:'clinic',position:{x:13,y:11}};
writeWorldLocation(storage,storageKey,interior);
assert.equal(currentArea(readWorldLocation(storage,storageKey,initialPreview())),'clinic','Interior location survives reload');
storage.setItem(storageKey,JSON.stringify({version:1,location:'landing',area:'landing',x:11,y:3}));
assert.deepEqual(readWorldLocation(storage,storageKey,initialPreview()).position,initialPreview().position,'Blocked saved tiles reset to the valid scene spawn');
storage.setItem(storageKey,'{broken');assert.deepEqual(readWorldLocation(storage,storageKey,initialPreview()).position,initialPreview().position);
assert.notEqual(worldLocationKey('campaign-a','run-a','visit-a','landing'),worldLocationKey('campaign-a','run-a','visit-b','landing'));
const {worldMapInput,validateMapLinks}=require('../src/lib/world-map.ts');
const {bellwaterTower}=require('../src/engine/core/adventure.ts');
assert(worldMapInput.safeParse(JSON.parse(JSON.stringify(maps.landing))).success);
assert(!worldMapInput.safeParse({...maps.landing,markers:[...maps.landing.markers,{...maps.landing.markers[0],key:'duplicate'}]}).success);
assert.throws(()=>validateMapLinks([{...maps.landing,markers:[{kind:'choose',key:'unknown',label:'Bad',at:{x:13,y:8}}]}],bellwaterTower.scenes,bellwaterTower.region.connections),/Unknown quest action/);
console.log('Interior doors, local services, party size, and map marker validation PASS.');
