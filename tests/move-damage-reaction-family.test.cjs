const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {inferReaction}=require('../scripts/infer-handbook-reaction.cjs');
const {authorizeV2}=require('../src/engine/core/v2/access.ts');
const {battleView}=require('../src/engine/core/v2/turns.ts');
const {prototypeAction}=require('../src/engine/core/prototype.ts');
const {PendingMoveReaction}=require('../src/engine/core/move-reactions.ts');
const {withDice}=require('../src/engine/core/random.ts');

const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const attack=moveId=>({action:'attack',actorId:'a',targetId:'b',moveId});
const answer=moveId=>({action:'move-reaction',actorId:'b',moveId});
function ready(moveId,b={},rules={}){
 const state=create({a:{moves:[moveId]},b,rules,initiative:[1,20]});
 return command(state,{action:'end-turn',actorId:'b'}).result.state;
}

for(const [screen,name,move,wrongMove] of [
 ['reflect','Reflect','tackle','ember'],
 ['light-screen','Light Screen','ember','tackle']
]){
 const source=require('../public/data/move_list.json').find(m=>m.name===name);
 assert(inferReaction(source));
 assert.equal(inferReaction({...source,description:source.description+' This lasts one round.'}),undefined);
 const state=ready(move,{moves:[screen],tempHP:2});
 const pending=command(state,attack(move),{faces:[19,6]}).result.state;
 const offer=pending.pendingMoveReaction.offer;
 assert.deepEqual(offer.moveIds,[screen]);
 assert.deepEqual(pending.pendingMoveReaction.faces,[19,6]);
 assert.deepEqual(pending.combatants,state.combatants);
 assert.deepEqual(pending.turn,state.turn);
 assert.equal(pending.rngState,state.rngState);
 assert(authorizeV2(pending,null,{memberId:'lab-member',player:true,manager:false,automated:false},answer(screen)));

 const applied=command(pending,answer(screen));
 const declined=command(pending,answer());
 const reduced=Math.floor(offer.incomingDamage/2);
 assert.deepEqual(applied.rolls.map(r=>r.value),[19,6]);
 assert.equal(actor(applied.result.state,'b').currentHP,200-Math.max(0,reduced-2));
 assert.equal(actor(applied.result.state,'b').temporaryHP,Math.max(0,2-reduced));
 assert.equal(applied.result.state.reactionAvailable.b,false);
 assert.equal(actor(applied.result.state,'b').pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(actor(declined.result.state,'b').currentHP,200-(offer.incomingDamage-2));
 assert.equal(declined.result.state.reactionAvailable.b,true);
 assert.equal(actor(declined.result.state,'b').pokemon.learnedMoves[0].pp.remaining,3);
 assert.equal(command(state,attack(move),{faces:[1]}).result.state.pendingMoveReaction,undefined);
 assert.equal(command(ready(wrongMove,{moves:[screen]}),attack(wrongMove),{faces:[19,6]}).result.state.pendingMoveReaction,undefined);
 assert.equal(command(ready(move,{moves:[{id:screen,pp:0}]}),attack(move),{faces:[19,6]}).result.state.pendingMoveReaction,undefined);

 const critical=command(state,attack(move),{faces:[20,6,6]}).result.state;
 assert(critical.pendingMoveReaction.offer.incomingDamage>offer.incomingDamage);
 const local=battleView({...state,rules:{...state.rules,rollMode:'digital'}});
 assert.throws(()=>withDice([19,6],true,()=>prototypeAction(local,registry,move,'a','b',true,undefined,undefined,prompt=>{
  assert.equal(prompt.incomingDamage,offer.incomingDamage);
  throw new PendingMoveReaction(prompt);
 })),PendingMoveReaction);
}

const immune=command(ready('tackle',{species:'gastly',moves:['reflect']}),attack('tackle'),{faces:[19,6]}).result.state;
assert.equal(immune.pendingMoveReaction,undefined);
assert.equal(actor(immune,'b').currentHP,200);
const area=command(ready('surf',{moves:['light-screen']}),{...attack('surf'),targetId:'a',areaPoint:{x:5,y:0,elevation:0}},{policy:'min'}).result.state;
assert.equal(area.pendingMoveReaction,undefined);
assert(actor(area,'b').currentHP<200);

const combo=ready('double-kick',{moves:['reflect']});
const comboPending=command(combo,attack('double-kick'),{faces:[19,6]}).result.state;
const comboResult=command(comboPending,answer('reflect'),{faces:[19,6]}).result;
assert.deepEqual(comboResult.events.attackBreakdown.multiHit.strikes.map(s=>s.damage.final),[3,6]);
console.log('Reflect and Light Screen: damage timing, damage type, critical hits, immunity, saves, multi-hit, PP, authorization, and replay PASS');
