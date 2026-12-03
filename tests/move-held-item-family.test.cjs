const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

function resolve(moveId, level, casterItem, targetItem, faces) {
 const initial=create({a:{level,moves:[{id:moveId,pp:3}],heldItemId:casterItem},b:{heldItemId:targetItem}});
 const {result}=command(initial,{action:'attack',actorId:'a',targetId:'b',moveId},{faces});
 const [caster,target]=['a','b'].map(id=>result.state.combatants.find(p=>p.id===id));
 assert.equal(caster.pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(result.state.turn.resources.actionAvailable,false);
 return {items:[caster.pokemon.heldItemId,target.pokemon.heldItemId],damage:200-target.currentHP};
}

for(const [tier,level] of [1,5,10,17].entries()){
 const count=[1,2,5,4][tier];
 const hit=[19,...Array(count).fill(2)];
 for(const move of ['covet','thief','knock-off']){
  const damage=count*2;
  assert.deepEqual(resolve(move,level,undefined,'target',[1]),{items:[undefined,'target'],damage:0});
  assert.deepEqual(resolve(move,level,undefined,undefined,hit),{items:[undefined,undefined],damage});
 }
 assert.deepEqual(resolve('covet',level,undefined,'target',hit),{items:['target',undefined],damage:count*2});
 assert.deepEqual(resolve('covet',level,'caster','target',hit).items,['caster','target']);
 assert.deepEqual(resolve('thief',level,undefined,'target',[...hit,1]).items,['target',undefined]);
 assert.deepEqual(resolve('thief',level,undefined,'target',[...hit,20]).items,[undefined,'target']);
 assert.deepEqual(resolve('thief',level,'caster','target',hit).items,['caster','target']);
 assert.deepEqual(resolve('knock-off',level,'caster','target',hit).items,['caster',undefined]);
 for(const [move,success,fail] of [['trick',19,1],['switcheroo',1,20]]){
  assert.deepEqual(resolve(move,level,'caster','target',[success]),{items:['target','caster'],damage:0});
  assert.deepEqual(resolve(move,level,'caster','target',[fail]),{items:['caster','target'],damage:0});
  assert.deepEqual(resolve(move,level,undefined,'target',[success]),{items:['target',undefined],damage:0});
 }
}
console.log('Held-item attack and swap family: four tiers, hit and save gates, empty slots, PP and replay PASS');
