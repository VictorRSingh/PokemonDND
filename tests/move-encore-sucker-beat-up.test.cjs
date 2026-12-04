'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {moveRestriction}=require('../src/engine/core/concentration.ts');
const {inferReaction}=require('../scripts/infer-handbook-reaction.cjs');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const pp=(s,id,move)=>get(s,id).pokemon.learnedMoves.find(m=>m.moveId===move).pp.remaining;
const attack=(moveId,targetId='b')=>({action:'attack',actorId:'a',targetId,moveId});
const end=(s,id)=>command(s,{action:'end-turn',actorId:id},{policy:'seeded'}).result.state;
const choose=(s,id,faces=[],policy='strict')=>command(s,{action:'move-reaction',actorId:'b',moveId:id},{faces,policy});
const ready=(move,level=1,a={},b={})=>end(create({a:{species:'machop',moves:['tackle','scratch'],...a},b:{species:'squirtle',level,moves:[move],...b},initiative:[1,20]}),'b');
const at=(x,y=0)=>({x,y,elevation:0});
for(const [level,turns] of [[1,1],[5,1],[10,2],[17,3]]){
 const s=ready('encore',level,{scores:{wis:1}},{scores:{wis:30}});
 const pending=command(s,attack('tackle')).result.state;
 assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,['encore']);
 assert.deepEqual(pending.pendingMoveReaction.faces,[]);
 const response=choose(pending,'encore',[1,19,6]).result,locked=response.state;
 assert.equal(pp(locked,'b','encore'),2);
 assert.equal(locked.reactionAvailable.b,false);
 assert.equal(pp(locked,'a','tackle'),19);
 assert.equal(get(locked,'b').currentHP,194);
 const effect=get(locked,'a').modifiers.find(m=>m.kind==='encore');
 assert.equal(effect.moveId,'tackle');assert.equal(effect.appliedRound,2);assert.equal(effect.expiresRound,1+turns);
 assert.equal(moveRestriction(locked,get(locked,'a'),'scratch'),undefined,'does not lock current turn');
 let next=end(end(locked,'a'),'b');
 for(let i=0;i<turns;i++){
  assert.match(moveRestriction(next,get(next,'a'),'scratch'),/Encore/);
  assert.throws(()=>command(next,attack('scratch'),{policy:'hit'}),/Encore/);
  assert.equal(moveRestriction(next,get(next,'a'),'tackle'),undefined);
  next=end(end(next,'a'),'b');
 }
 assert.equal(moveRestriction(next,get(next,'a'),'scratch'),undefined);
 assert(!get(next,'a').modifiers?.some(m=>m.kind==='encore'));
 const resist=ready('encore',level,{scores:{wis:30}},{scores:{wis:10}});
 const resistPending=command(resist,attack('tackle')).result.state;
 const saved=choose(resistPending,'encore',[20,19,6]).result.state;
 assert(!get(saved,'a').modifiers?.some(m=>m.kind==='encore'));
 const declined=choose(pending,undefined,[19,6]).result.state;
 assert.equal(pp(declined,'b','encore'),3);
 assert(!get(declined,'a').modifiers?.some(m=>m.kind==='encore'));
}
for(const [level,count,sides] of [[1,1,6],[5,1,12],[10,2,8],[17,4,6]]){
 const s=ready('sucker-punch',level,{scores:{str:10}},{scores:{str:18}});
 const pending=command(s,attack('tackle')).result.state;
 assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,['sucker-punch']);
 assert.deepEqual(pending.pendingMoveReaction.faces,[],'offer before attack roll');
 const result=choose(pending,'sucker-punch',[19,...Array(count).fill(sides),1]).result;
 assert.equal(get(result.state,'a').currentHP,200-Math.floor((count*sides+4)/2));
 assert.equal(get(result.state,'b').currentHP,200);
 assert.equal(pp(result.state,'b','sucker-punch'),2);
 assert.equal(result.state.reactionAvailable.b,false);
 assert.equal(result.events.attackBreakdown.accuracy.hit,false);
 assert.equal(result.events.attackBreakdown.accuracy.condition,'normal');
 const miss=choose(pending,'sucker-punch',[1,19,6]).result.state;
 assert.equal(get(miss,'a').currentHP,200);
 assert.equal(get(miss,'b').currentHP,194);
 const declined=choose(pending,undefined,[19,6]).result.state;
 assert.equal(pp(declined,'b','sucker-punch'),3);
}
const ranged=ready('sucker-punch',1,{moves:['water-gun']});
assert.equal(command(ranged,attack('water-gun'),{policy:'hit'}).result.state.pendingMoveReaction,undefined);
const diving=ready('sucker-punch',1,{moves:['dragon-ascent']});
assert.deepEqual(command(diving,attack('dragon-ascent')).result.state.pendingMoveReaction.offer.moveIds,['sucker-punch'],'Dragon Ascent declares a melee attack despite its header range');

const area=ready('encore',10,{moves:['thunder'],scores:{wis:1}},{scores:{wis:30}});
const areaPending=command(area,attack('thunder','a')).result.state;
assert.deepEqual(areaPending.pendingMoveReaction.offer.moveIds,['encore']);
const areaResponse=choose(areaPending,'encore',[1],'max').result.state;
assert.equal(get(areaResponse,'a').modifiers.find(m=>m.kind==='encore').moveId,'thunder');
assert.equal(pp(areaResponse,'a','thunder'),4);
assert.equal(pp(areaResponse,'b','encore'),2);
const lethal=ready('sucker-punch',1,{hp:1},{scores:{str:18}});
const lethalPending=command(lethal,attack('tackle')).result.state;
const lethalResult=choose(lethalPending,'sucker-punch',[19,6]);
assert.equal(get(lethalResult.result.state,'a').currentHP,0);
assert.equal(get(lethalResult.result.state,'b').currentHP,200);
assert.deepEqual(lethalResult.rolls.map(r=>r.value),[19,6],'no incoming attack after faint');
assert.equal(pp(lethalResult.result.state,'b','sucker-punch'),2);
for(const level of [1,5,10,17]){
 const s=create({rules:{activePokemonLimit:6},a:{species:'machop',level,scores:{str:18},moves:['beat-up']},b:{maxHP:500},extra:[
  {id:'c',side:0,reserve:true,spec:{}},
  {id:'d',side:0,reserve:true,spec:{}},
  {id:'e',side:0,reserve:true,spec:{hp:0}},
  {id:'f',side:0,reserve:true,spec:{volatile:[{kind:'asleep',sourceId:'a',appliedRound:1,remainingRounds:3}]}},
  {id:'g',side:0,spec:{position:at(-5)}}
 ],initiative:[20,1,2]});
 const result=command(s,attack('beat-up'),{faces:[19,6,1,19,6]}).result;
 const multi=result.events.attackBreakdown.multiHit;
 assert.equal(multi.strikes.length,3);
 assert.deepEqual(multi.strikes.map(x=>x.accuracy.hit),[true,false,true]);
 assert.equal(multi.total,20);
 assert.equal(get(result.state,'b').currentHP,480);
 assert.equal(pp(result.state,'a','beat-up'),4);
 assert.equal(result.state.turn.resources.actionAvailable,false);
}
const lone=create({a:{moves:['beat-up']}});
assert.equal(command(lone,attack('beat-up'),{policy:'hit'}).result.events.attackBreakdown.multiHit.strikes.length,1);
for(const name of ['Encore','Sucker Punch']){const m=require('../public/data/move_list.json').find(x=>x.name===name);assert(inferReaction(m));assert.equal(inferReaction({...m,description:m.description+' altered'}),undefined)}
let delayed=create({a:{species:'machop',moves:['future-sight'],scores:{wis:30}},b:{species:'squirtle',moves:['encore'],scores:{wis:1}},initiative:[1,20]});
delayed=end(delayed,'b');
const future=command(delayed,{action:'attack',actorId:'a',targetId:'b',moveId:'future-sight'},{policy:'seeded'}).result.state;
assert.deepEqual(future.pendingMoveReaction.offer.moveIds,['encore'],'Encore is offered when the delayed move first targets its recipient');
const futureResolved=choose(future,'encore',[1],'hit').result.state;
assert.ok(futureResolved.concentrationEvents.some(message=>message.includes('Encore:')),'reaction resolves during the delayed move activation');
console.log('Encore, Sucker Punch, Beat Up: all level tiers, action/reaction costs, misses, saves, lock expiry, preemptive faint and roster restrictions PASS');
