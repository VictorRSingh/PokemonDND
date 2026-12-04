'use strict';
const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {effectivePokemonTypes,effectiveDefensivePokemonTypes,effectiveTypeMultiplier}=require('../src/engine/core/effective-types.ts');
const {readV2Snapshot}=require('../src/engine/core/v2/snapshot.ts');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const at=(x,y=0)=>({x,y,elevation:0});
const sleep={kind:'asleep',sourceId:'a',appliedRound:1,remainingRounds:3};
const cast=(s,id,faces,point)=>command(s,{action:'attack',actorId:'a',targetId:'a',moveId:id,...(point?{areaPoint:point}:{})},{faces}).result;
for(const [level,n,d] of [[1,5,4],[5,3,10],[10,5,8],[17,8,8]]){
 const s=create({a:{species:'charmander',moves:['burn-up'],level,position:at(-10)},b:{species:'machop',maxHP:500,position:at(0)},extra:[{id:'c',side:1,spec:{species:'machop',position:at(10),maxHP:500}}],initiative:[20,2,1]});
 for(const face of [1,20]){
  const r=cast(s,'burn-up',[face,...Array(n).fill(d)],at(0)),a=get(r.state,'a'),b=get(r.state,'b');
  assert.equal(a.burnedUp,true);
  assert.deepEqual(effectivePokemonTypes(a,['fire']),[]);
  assert.deepEqual(effectiveDefensivePokemonTypes(a,['fire']),[]);
  assert.equal(effectiveTypeMultiplier('water',a,registry.getSpecies('charmander'),registry),1);
  assert.equal(b.currentHP,500-(face===20?Math.floor((n*d+levelToStab(level))/2):n*d+levelToStab(level)));
  assert.equal(b.nonvolatile?.kind,face===1?'burned':undefined);
  assert.equal(get(r.state,'c').currentHP,500);
  assert.equal(a.pokemon.learnedMoves[0].pp.remaining,2);
  assert.equal(r.state.turn.resources.actionAvailable,false);
  assert.throws(()=>readV2Snapshot({...r.state,combatants:r.state.combatants.map(p=>p.id==='a'?{...p,burnedUp:'yes'}:p)}),/Invalid Burn Up state/);
 }
}
function levelToStab(level){return Math.floor((level+1)/4);}
const dual=create({a:{species:'charizard',moves:['burn-up'],position:at(-10)},b:{species:'machop',maxHP:500,position:at(0)}});
const dualResult=cast(dual,'burn-up',[1,4,4,4,4,4],at(0));
assert.deepEqual(effectivePokemonTypes(get(dualResult.state,'a'),['fire','flying']),['flying']);
for(const [level,n] of [[1,3],[5,4],[10,5],[17,6]]){
 const s=create({a:{species:'machop',moves:['nightmare'],level},b:{species:'machop',maxHP:500,volatile:[sleep]},extra:[{id:'c',side:1,spec:{species:'machop',position:at(10),maxHP:500}}],initiative:[20,2,1]});
 const r=cast(s,'nightmare',Array(n).fill(6));
 assert.equal(get(r.state,'b').currentHP,500-n*6);
 assert.equal(get(r.state,'b').volatile[0].kind,'asleep');
 assert.equal(get(r.state,'c').currentHP,500);
 assert.equal(get(r.state,'a').pokemon.learnedMoves[0].pp.remaining,9);
 assert.equal(r.state.turn.resources.actionAvailable,false);
}
const awake=create({a:{moves:['nightmare']}});assert.equal(get(cast(awake,'nightmare',[]).state,'b').currentHP,200);
console.log('Burn Up and Nightmare: four tiers, saves, burn, area selection, permanent encounter typing, sleep filtering, PP/action and replay PASS');
