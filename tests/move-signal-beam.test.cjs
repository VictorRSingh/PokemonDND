'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
for(const [level,count,sides] of [[1,1,12],[5,2,8],[10,2,12],[17,6,6]]){
 const s=create({a:{species:'machop',moves:['signal-beam'],level},b:{species:'machop',maxHP:500}});
 const cast=faces=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'signal-beam'},{faces,policy:'strict'}).result;
 for(const natural of [18,19,20]){
  const n=natural===20?count*2:count;
  const r=cast([natural,...Array(n).fill(sides)]);
  assert.equal(r.events.attackBreakdown.damage.subtotal,n*sides);
  assert.equal(get(r.state,'b').volatile.some(x=>x.kind==='confused'),natural>=19);
  assert.equal(get(r.state,'a').pokemon.learnedMoves[0].pp.remaining,9);
  assert.equal(r.state.turn.resources.actionAvailable,false);
 }
 const miss=cast([1]);
 assert.equal(get(miss.state,'b').currentHP,500);
 assert.equal(get(miss.state,'b').volatile.some(x=>x.kind==='confused'),false);
}
console.log('Signal Beam: four level bands, threshold 19, critical, miss and resource use PASS');
