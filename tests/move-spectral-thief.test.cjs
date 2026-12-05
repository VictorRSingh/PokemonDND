'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {readV2Snapshot}=require('../src/engine/core/v2/snapshot.ts');
const {statAttackBonus,statDamageBonus}=require('../src/engine/core/special-moves.ts');
const {effectiveAC}=require('../src/engine/core/defensive-effects.ts');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const effect=(kind,extra={})=>({kind,expiresRound:11,...extra});
const at=(x,y=0)=>({x,y,elevation:0});
const build=level=>{const s=create({a:{species:'machop',level,moves:['spectral-thief'],position:at(-20)},b:{species:'machop',position:at(20)},terrain:{'0,0':'wall'}});return readV2Snapshot({...s,combatants:s.combatants.map(c=>c.id==='b'?{...c,modifiers:[effect('shell-smash'),effect('rock-polish'),effect('growl'),effect('embargo')]}:c)});};
const cast=(s,faces)=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'spectral-thief'},{faces,policy:'seeded'}).result;
for(const [level,count,sides] of [[1,4,6],[5,2,10],[10,3,10],[17,4,12]]){
 const s=build(level),r=cast(s,[19,...Array(count).fill(sides)]);
 const a=get(r.state,'a'),b=get(r.state,'b');
 assert.equal(a.position.x,15);assert.equal(a.pokemon.learnedMoves[0].pp.remaining,4);
 assert.equal(statAttackBonus(a),1);assert.equal(statDamageBonus(a),1);assert.equal(effectiveAC(a),12);
 assert.equal(effectiveAC(b),9);assert.equal(statDamageBonus(b),0);
 assert.ok(b.modifiers.some(m=>m.kind==='growl'));assert.ok(b.modifiers.some(m=>m.kind==='embargo'));
 assert.equal(r.state.turn.resources.actionAvailable,false);
 assert.ok(b.currentHP<get(s,'b').currentHP);
 const miss=cast(s,[1]);assert.deepEqual(get(miss.state,'b').modifiers,get(s,'b').modifiers);assert.equal(get(miss.state,'a').position.x,15);
}
console.log('Spectral Thief: four tiers, teleport through cover, steal positive components only, retained penalties, miss, PP/action and replay PASS');
