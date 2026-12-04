const assert=require('node:assert/strict');
const {create,command,summary,registry}=require('../scripts/move-sandbox.cjs');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const {statusRestrictions}=require('../src/engine/core/status-rules.ts');
const act=(s,id,faces,actorId='a',targetId='b')=>command(s,{action:'attack',actorId,targetId,moveId:id},{faces});
const end=(s,id)=>command(s,{action:'end-turn',actorId:id}).result.state;
const actor=(s,id)=>s.combatants.find(c=>c.id===id);
const mods=(s,id,kind)=>actor(s,id).modifiers?.filter(m=>m.kind===kind)??[];
for(const [i,level] of [1,5,10,17].entries()){
 const [count]=compiledDirectMoves['air-slash'].dice[i].split('d').map(Number),damage=Array(count).fill(2);
 for(const face of [14,15]){
  const s=create({a:{level,moves:['air-slash']}});
  assert.equal(actor(act(s,'air-slash',[face,...damage]).result.state,'b').volatile.some(m=>m.kind==='flinched'),face===15);
  const late=end(create({a:{level,moves:['air-slash']},initiative:[1,20]}),'b');
  assert(!actor(act(late,'air-slash',[face,...damage]).result.state,'b').volatile.some(m=>m.kind==='flinched'));
 }
 let s=create({a:{level,moves:[{id:'mud-slap',pp:10}]},b:{maxHP:1000}});
 const [n]=compiledDirectMoves['mud-slap'].dice[i].split('d').map(Number);
 for(let k=1;k<=6;k++){s=act(s,'mud-slap',[19,...Array(n).fill(2)]).result.state;assert.equal(mods(s,'b','mud-slap').length,Math.min(k,5));s=end(s,'a');if(k<6)s=end(s,'b');}
 const attack=act(s,'tackle',[1],'b','a');assert.equal(attack.result.events.attackBreakdown.accuracy.modifier,-3);
 const clear=command(s,{action:'clear-mud',actorId:'b'}).result.state;assert.equal(mods(clear,'b','mud-slap').length,0);assert.equal(summary(clear).turn.resources.actionAvailable,false);
 assert.throws(()=>command(clear,{action:'clear-mud',actorId:'b'}),/No mud/);
 for(const pass of [true,false]){
  let m=create({a:{level,moves:['mean-look']}});
  m=act(m,'mean-look',[pass?20:1]).result.state;assert.equal(mods(m,'b','mean-look').length,pass?0:1);
  if(!pass)for(let j=1;j<=3;j++){m=end(end(m,'a'),'b');assert.equal(mods(m,'b','mean-look').length,j===3?0:1);}
 }
 let web=create({a:{level,moves:['spider-web']}});
 const hit=act(web,'spider-web',[19]);web=hit.result.state;assert.equal(summary(web).pokemon.b.hp,200);assert.equal(mods(web,'b','spider-web').length,1);assert(statusRestrictions(actor(web,'b')).restrained);assert.equal(summary(web).pokemon.b.speed,0);
 web=end(web,'a');
 const fail=command(web,{action:'escape-web',actorId:'b'},{faces:[1]}).result.state;assert.equal(mods(fail,'b','spider-web').length,1);assert.equal(summary(fail).turn.resources.actionAvailable,false);
 const escaped=command(web,{action:'escape-web',actorId:'b'},{faces:[20]}).result.state;assert.equal(mods(escaped,'b','spider-web').length,0);assert.equal(summary(escaped).pokemon.b.speed,30);
 assert.equal(mods(act(create({a:{moves:['spider-web']}}),'spider-web',[1]).result.state,'b','spider-web').length,0);
}
function withReserve(s){const a=actor(s,'a');return {...s,combatants:[...s.combatants,{...a,id:'reserve',pokemon:{...a.pokemon,id:'reserve'},deployment:'recalled',position:undefined,entry:undefined,modifiers:[],volatile:[]}]};}
for(const id of ['mean-look','spider-web']){
 let s=withReserve(create({b:{moves:[id]},initiative:[1,20]}));s=act(s,id,[id==='mean-look'?1:19],'b','a').result.state;s=end(s,'b');
 assert.throws(()=>command(s,{action:'switch',actorId:'a',incomingId:'reserve'}),/cannot switch/);
}
console.log('Air Slash turn order, Mud-Slap stack and clear, Mean Look expiry, Spider Web escape and switching: four level bands PASS');

const prison=create({rules:{activePokemonLimit:2},a:{moves:['imprison','tackle','protect']},b:{moves:['water-gun','tackle','protect']},extra:[{id:'c',side:0,spec:{moves:['tackle'],position:{x:0,y:5,elevation:0}}}]});
const advanceTo=(s,id)=>{for(let i=0;i<s.initiative.length;i++){if(s.initiative[s.turn.slotIndex].combatantIds.includes(id))return s;const current=s.initiative[s.turn.slotIndex].combatantIds[0];s=end(s,current);}throw Error('Turn unavailable for '+id);};
const saved=act(prison,'imprison',[20]).result.state;
assert.equal(mods(saved,'a','imprison').length,0);
const failed=act(prison,'imprison',[1]).result.state;
assert.equal(mods(failed,'a','imprison')[0].expiresRound,11);
assert.equal(actor(failed,'a').pokemon.learnedMoves[0].pp.remaining,4);
const confined=advanceTo(failed,'b');
assert.throws(()=>act(confined,'tackle',[19,4],'b','a'),/Blocked by Imprison/);
const exposed={...confined,reactionAvailable:{...confined.reactionAvailable,a:false}};
const unaffected=act(exposed,'water-gun',[1],'b','a').result.state;
assert.equal(unaffected.turn.resources.actionAvailable,false);
const cTurn=advanceTo(unaffected,'c');
assert.equal(cTurn.initiative[cTurn.turn.slotIndex].id,'c');
const hit=act(cTurn,'tackle',[19,4],'c','b').result.state;
assert.equal(hit.pendingMoveReaction,undefined,'A shared reaction move is also imprisoned');
assert.equal(hit.reactionAvailable.b,true);
const aTurn=advanceTo(hit,'a');
const released=command(aTurn,{action:'end-concentration',actorId:'a'}).result.state;
const bTurn=advanceTo(released,'b');
const offered=act(bTurn,'tackle',[],'b','a').result.state;
assert.deepEqual(offered.pendingMoveReaction.offer.moveIds,['protect']);
console.log('Imprison: successful and failed saves, shared action and reaction restrictions, unshared action, PP, concentration release and replay PASS');
