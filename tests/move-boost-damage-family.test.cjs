const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

const effect=(kind,fields={})=>({kind,expiresRound:10,...fields});
const boosts=[
 effect('hone-claws'),effect('bulk-up-ac'),effect('focus-energy'),effect('harden',{amount:2}),
 effect('persistent-attack-penalty',{amount:2}),effect('persistent-ac-penalty',{amount:2})
];
for(const [tier,level] of [1,5,10,17].entries()){
 for(const [moveId,base,extra,onTarget] of [
  ['stored-power',tier+1,3,false],
  ['power-trip',1,5,false],
  ['punishment',tier+1,2,true]
 ]){
  const initial=create({
   a:{level,moves:[{id:moveId,pp:3}],...(onTarget?{}:{modifiers:boosts})},
   b:{...(onTarget?{modifiers:boosts}:{})}
  });
  const input={action:'attack',actorId:'a',targetId:'b',moveId};
  const hit=command(initial,input,{faces:[18,...Array(base+extra).fill(2)]}).result;
  const miss=command(initial,input,{faces:[1]}).result;
  assert.equal(hit.events.attackBreakdown.damage.rolls[0].faces.length,base+extra);
  assert.equal(miss.events.attackBreakdown.damage,undefined);
  assert.equal(hit.state.combatants.find(p=>p.id==='a').pokemon.learnedMoves[0].pp.remaining,2);
 }
}
const state=create({
 a:{moves:['stored-power']},
 extra:[
  {id:'c',side:0,spec:{position:{x:0,y:5,elevation:0},modifiers:[effect('barrier')]}},
  {id:'d',side:0,spec:{position:{x:0,y:10,elevation:0},modifiers:[effect('growth',{targetId:'a'})]}}
 ],
 initiative:[20,1,2,3]
});
const aura=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'stored-power'},{faces:[15,1,2,2,2]});
assert.equal(aura.result.events.attackBreakdown.damage.rolls[0].faces.length,3);
console.log('Stored Power, Power Trip and Punishment: four tiers, stat/effect counting, allied boosts, PP and replay PASS');
