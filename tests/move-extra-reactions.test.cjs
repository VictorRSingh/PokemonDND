'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const get=(s,id)=>s.combatants.find(p=>p.id===id);
const ready=(move,b)=>command(create({a:{moves:[move],ac:1},b,initiative:[1,20]}),{action:'end-turn',actorId:'b'}).result.state;
const attack=(s,move,faces)=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId:move},{faces,policy:'seeded'}).result.state;
const react=(s,id,moveId,faces)=>command(s,{action:'move-reaction',actorId:id,moveId},{faces,policy:'seeded'}).result;
const revenge=ready('tackle',{moves:['revenge'],scores:{str:30,dex:30}});
const rp=attack(revenge,'tackle',[19,6]);assert.deepEqual(rp.pendingMoveReaction.offer.moveIds,['revenge']);
const rr=react(rp,'b','revenge',[19,19]);assert.match(rr.message,/Revenge returned/);assert.ok(get(rr.state,'a').currentHP<200);assert.equal(get(rr.state,'b').pokemon.learnedMoves[0].pp.remaining,2);
assert.equal(rr.state.reactionAvailable.b,false);
assert.equal(attack(ready('water-gun',{moves:['revenge']}),'water-gun',[19,6]).pendingMoveReaction,undefined);
const mirror=ready('water-gun',{moves:['mirror-coat'],scores:{con:30,wis:30}});
const mp=attack(mirror,'water-gun',[19,6]);assert.deepEqual(mp.pendingMoveReaction.offer.moveIds,['mirror-coat']);
const mr=react(mp,'b','mirror-coat',[6,19,6]);assert.equal(get(mr.state,'b').currentHP,200);assert.ok(get(mr.state,'a').currentHP<200);assert.match(mr.message,/Mirror Coat deflected/);
assert.equal(get(mr.state,'b').pokemon.learnedMoves[0].pp.remaining,2);
assert.equal(attack(ready('tackle',{moves:['mirror-coat']}),'tackle',[19,6]).pendingMoveReaction,undefined);
const m2=ready('water-gun',{moves:['mirror-coat']});const reduced=react(attack(m2,'water-gun',[19,6]),'b','mirror-coat',[2]);assert.equal(get(reduced.state,'b').currentHP,199);assert.match(reduced.message,/Mirror Coat reduced damage to 1/);
const build=(side,distance=5,species='squirtle')=>{let s=create({a:{moves:['tackle']},b:{},extra:[{id:'c',side,spec:{species,moves:['hold-hands'],position:{x:side===0?-distance:5+distance,y:0,elevation:0}}}],initiative:[12,1,20]});return command(s,{action:'end-turn',actorId:'c'}).result.state;};
for(const side of [0,1]){
 const s=build(side);const pending=attack(s,'tackle',[]);assert.equal(pending.pendingMoveReaction.offer.actorId,'c');assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,['hold-hands']);
 const chosen=react(pending,'c','hold-hands',[19,6]),declined=react(pending,'c',undefined,[19,6]);
 assert.equal(chosen.events.attackBreakdown.accuracy.modifier,declined.events.attackBreakdown.accuracy.modifier+(side===0?1:0));assert.equal(chosen.events.attackBreakdown.accuracy.ac,declined.events.attackBreakdown.accuracy.ac+(side===1?1:0));
 assert.equal(get(chosen.state,'c').pokemon.learnedMoves[0].pp.remaining,19);assert.equal(chosen.state.reactionAvailable.c,false);
}
assert.deepEqual(attack(build(0,10,'onix'),'tackle',[]).pendingMoveReaction.offer.moveIds,['hold-hands']);
assert.equal(attack(build(0,10),'tackle',[19,6]).pendingMoveReaction,undefined);
console.log('Revenge, Mirror Coat, Hold Hands: retaliation cap, ranged reduction/deflection, attack/AC aid, PP, replay PASS');
