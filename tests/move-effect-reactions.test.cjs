'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const get=(s,id)=>s.combatants.find(p=>p.id===id);
const ready=(move,b,a={})=>command(create({a:{moves:[move],...a},b,initiative:[1,20]}),{action:'end-turn',actorId:'b'}).result.state;
const attack=(s,move,targetId,faces)=>command(s,{action:'attack',actorId:'a',targetId,moveId:move},{faces,policy:'seeded'}).result;
const react=(s,id,moveId,faces=[])=>command(s,{action:'move-reaction',actorId:id,moveId},{faces,policy:'seeded'}).result;
const h=ready('recover',{moves:['heal-block']},{hp:50});
const hp=attack(h,'recover','a',[]).state;assert.deepEqual(hp.pendingMoveReaction.offer.moveIds,['heal-block']);
const hr=react(hp,'b','heal-block'),hd=react(hp,'b',undefined);
assert.equal(get(hr.state,'a').currentHP,50);assert.ok(get(hd.state,'a').currentHP>50);
assert.match(hr.message,/Heal Block prevented/);assert.equal(get(hr.state,'b').pokemon.learnedMoves[0].pp.remaining,2);assert.equal(hr.state.reactionAvailable.b,false);
const m=ready('hypnosis',{moves:['magic-coat']});
const mp=attack(m,'hypnosis','b',[1]).state;assert.deepEqual(mp.pendingMoveReaction.offer.moveIds,['magic-coat']);
const mr=react(mp,'b','magic-coat');for(const id of ['a','b'])assert.ok(get(mr.state,id).volatile.some(v=>v.kind==='asleep'));
assert.match(mr.message,/Magic Coat reflected asleep/);assert.equal(get(mr.state,'b').pokemon.learnedMoves[0].pp.remaining,2);
assert.equal(attack(m,'hypnosis','b',[20]).state.pendingMoveReaction,undefined);
for(const [level,count,sides] of [[1,1,10],[5,2,8],[10,5,4],[17,4,8]]){
 const s=ready('shell-smash',{moves:['strength-sap'],hp:50,level});
 const p=attack(s,'shell-smash','a',[]).state;assert.deepEqual(p.pendingMoveReaction.offer.moveIds,['strength-sap']);
 const r=react(p,'b','strength-sap',Array(count).fill(sides));
 assert.ok(get(r.state,'b').currentHP>50);assert.equal(get(r.state,'a').modifiers.some(m=>m.kind==='shell-smash'),false);
 assert.ok(get(r.state,'a').modifiers.some(m=>m.kind==='stat-transfer'&&m.statDelta.ac===-1));
 assert.equal(get(r.state,'b').pokemon.learnedMoves[0].pp.remaining,2);assert.equal(r.state.reactionAvailable.b,false);
 assert.match(r.message,/Strength Sap negated/);
}
console.log('Heal Block, Magic Coat and Strength Sap: recovery denial, actual status reflection, negative component retention, tiered healing, PP/reaction and replay PASS');
