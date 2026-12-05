'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const cast=(state,moveId,targetId,faces=[])=>command(state,{action:'attack',actorId:'a',moveId,targetId},{faces,policy:'hit'}).result.state;

let state=create({rules:{activePokemonLimit:3},
  a:{moves:['roar-of-time','tackle'],scores:{str:20,wis:20}},
  b:{species:'machop'},
  extra:[
    {id:'c',side:1,spec:{species:'machop',position:{x:0,y:5,elevation:0}}},
    {id:'d',side:1,spec:{species:'machop',position:{x:5,y:5,elevation:0}}}
  ]
});
state=cast(state,'roar-of-time','a',[1]);
const roar=actor(state,'a').roarOfTime;
assert.ok(roar.targetIds.includes('b'));
assert.ok(roar.targetIds.includes('c'));
assert.equal(roar.remaining,roar.targetIds.length);
assert.ok(roar.remaining>=2,'each qualifying target grants an additional action');

for(const targetId of roar.targetIds){
  state=cast(state,'tackle',targetId);
  assert.ok(actor(state,targetId).currentHP<200);
}
assert.equal(actor(state,'a').roarOfTime,undefined);
assert.ok(actor(state,'a').modifiers.some(effect=>effect.kind==='attack-recharge'));

console.log('Roar of Time source-parity assertions passed');
