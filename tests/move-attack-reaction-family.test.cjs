const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {authorizeV2}=require('../src/engine/core/v2/access.ts');
const {applyV2Combat,transitionV2Encounter}=require('../src/engine/core/v2/combat.ts');
const {readV2Snapshot}=require('../src/engine/core/v2/snapshot.ts');
const {inferReaction}=require('../scripts/infer-handbook-reaction.cjs');

const at=(x,y=0)=>({x,y,elevation:0});
const actor=(s,id)=>s.combatants.find(p=>p.id===id);
const actorId=s=>s.initiative[s.turn.slotIndex].combatantIds[0];
const advanceTo=(s,id)=>{
 for(let i=0;i<s.combatants.length;i++){
  if(actorId(s)===id)return s;
  s=command(s,{action:'end-turn',actorId:actorId(s)}).result.state;
 }
 throw Error('Turn unavailable');
};
const attack={action:'attack',actorId:'a',targetId:'b',moveId:'tackle'};
const pendingChoice=(state,reactorId,moveId,input=attack)=>{
 const pending=command(state,input).result.state;
 assert.equal(pending.pendingMoveReaction.offer.actorId,reactorId);
 assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,[moveId]);
 assert.deepEqual(pending.reactionAvailable,state.reactionAvailable);
 assert.deepEqual(pending.turn,state.turn);
 assert.deepEqual(pending.combatants,state.combatants);
 assert.equal(pending.rngState,state.rngState);
 return pending;
};

const noble='noble-roar';
const baby='baby-doll-eyes';
for(const [moveId,reactor] of [[noble,'b'],[baby,'c']]){
 const initial=create({
  a:{moves:['tackle','aerial-ace']},
  b:reactor==='b'?{moves:[noble]}:{},
  extra:reactor==='c'?[{id:'c',side:1,spec:{moves:[baby],position:at(5,5)}}]:[],
  initiative:reactor==='b'?[1,20]:[1,15,20]
 });
 const state=advanceTo(initial,'a');
 const pending=pendingChoice(state,reactor,moveId);
 const response={action:'move-reaction',actorId:reactor,moveId};
 assert.equal(authorizeV2(pending,null,{memberId:'lab-member',player:true,manager:false,automated:false},response),'Human DM permission required for opponent actions');
 assert.equal(authorizeV2(pending,null,{memberId:'gm',player:false,manager:true,automated:false},response),undefined);
 assert.throws(()=>command(pending,attack),/Resolve the pending/);
 assert.throws(()=>command(pending,{...response,actorId:'a'}),/No reaction available/);
 assert.throws(()=>command(pending,{...response,moveId:'struggle'}),/Invalid move reaction choice/);
 assert.throws(()=>applyV2Combat(pending,state.version,response,{registry}),/Stale encounter version/);
 const restored=readV2Snapshot(JSON.parse(JSON.stringify(pending)));
 const missed=command(restored,response,{faces:[19,1]}).result;
 assert.equal(missed.events.attackBreakdown.accuracy.condition,'disadvantage');
 assert.equal(missed.events.attackBreakdown.accuracy.hit,false);
 assert.equal(missed.state.pendingMoveReaction,undefined);
 assert.equal(missed.state.reactionAvailable[reactor],false);
 assert.equal(actor(missed.state,reactor).pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(actor(missed.state,'a').pokemon.learnedMoves[0].pp.remaining,actor(state,'a').pokemon.learnedMoves[0].pp.remaining-1);
 assert.equal(missed.state.turn.resources.actionAvailable,false);
 const declined=command(restored,{...response,moveId:undefined},{faces:[19,2]}).result;
 assert.equal(declined.events.attackBreakdown.accuracy.condition,'normal');
 assert.equal(declined.state.reactionAvailable[reactor],true);
 assert.equal(actor(declined.state,reactor).pokemon.learnedMoves[0].pp.remaining,3);
 assert.equal(command(state,{...attack,moveId:'aerial-ace'},{faces:[2]}).result.state.pendingMoveReaction,undefined);
 const terminated=transitionV2Encounter(restored,'terminate',restored.version);
 assert.equal(terminated.pendingMoveReaction,undefined);
}

const ground=create({a:{moves:[noble]},b:{moves:['tackle']},initiative:[1,20]});
const movement={action:'move',actorId:'a',path:[at(-5)],reactions:[{actorId:'b',moveId:'tackle'}]};
const eligible=advanceTo(ground,'a');
const pending=pendingChoice(eligible,'a',noble,movement);
assert.deepEqual(actor(pending,'a').position,at(0));
const passed=command(pending,{action:'move-reaction',actorId:'a',moveId:noble},{faces:[19,1]}).result.state;
assert.deepEqual(actor(passed,'a').position,at(-5));
assert.equal(actor(passed,'a').currentHP,200);
assert.equal(passed.reactionAvailable.a,false);
assert.equal(passed.reactionAvailable.b,false);

for(const name of ['Baby-Doll Eyes','Noble Roar']){
 const source=require('../public/data/move_list.json').find(m=>m.name===name);
 assert(inferReaction(source));
 assert.equal(inferReaction({...source,description:source.description+' The target also faints.'}),undefined);
}
console.log('Baby-Doll Eyes and Noble Roar: choice authorization, decline, PP, opportunity attacks, attack conditions and replay PASS');

const confused=create({
 a:{moves:['tackle'],volatile:[{kind:'confused',appliedRound:1,sourceId:'b'}]},
 b:{moves:[noble]},initiative:[1,20]
});
const ready=advanceTo(confused,'a');
const withPrefix=command(ready,attack,{faces:[20]}).result.state;
assert.deepEqual(withPrefix.pendingMoveReaction.faces,[20]);
const answer={action:'move-reaction',actorId:'b',moveId:noble};
const resolved=command(withPrefix,answer,{faces:[19,1]});
assert.deepEqual(resolved.rolls.map(roll=>roll.value),[20,19,1]);
assert.equal(resolved.result.events.attackBreakdown.accuracy.condition,'disadvantage');
assert(!actor(resolved.result.state,'a').volatile.some(effect=>effect.kind==='confused'));

const automated={...ready,combatants:ready.combatants.map(p=>p.id==='a'?{...p,volatile:[]}:p),rules:{...ready.rules,rollMode:'digital'}};
const automatedResult=applyV2Combat(automated,automated.version,attack,{registry,automated:true}).result;
assert.equal(automatedResult.state.pendingMoveReaction,undefined);
assert.equal(automatedResult.events.attackBreakdown.accuracy.condition,'disadvantage');

const {prototypeAction}=require('../src/engine/core/prototype.ts');
const {battleView}=require('../src/engine/core/v2/turns.ts');
const {withDice}=require('../src/engine/core/random.ts');
const {PendingMoveReaction}=require('../src/engine/core/move-reactions.ts');
const local=battleView(automated);
assert.throws(()=>withDice([],true,()=>prototypeAction(local,registry,'tackle','a','b',true,undefined,undefined,offer=>{
 throw new PendingMoveReaction(offer);
})),PendingMoveReaction);
const localResult=withDice([19,1],true,()=>prototypeAction(local,registry,'tackle','a','b',true,undefined,undefined,()=>noble)).result;
assert.equal(localResult.attackBreakdown.accuracy.condition,'disadvantage');
assert.equal(localResult.state.reactionAvailable.b,false);
console.log('Move reactions: physical dice prefix, automated opponent and local prototype PASS');

const combo=create({a:{moves:['double-kick']},b:{moves:[baby]},initiative:[1,20]});
const comboAttack={...attack,moveId:'double-kick'};
const firstOffer=pendingChoice(advanceTo(combo,'a'),'b',baby,comboAttack);
const comboResult=command(firstOffer,{action:'move-reaction',actorId:'b',moveId:baby},{faces:[19,18,2,19,2]}).result;
assert.deepEqual(comboResult.events.attackBreakdown.multiHit.strikes.map(strike=>strike.accuracy.condition),['disadvantage','normal']);
