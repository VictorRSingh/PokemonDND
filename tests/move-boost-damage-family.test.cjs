const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

for(const id of ['howl','focus-energy']){
 let state=create({a:{moves:[{id,pp:10},'tackle']},b:{}});
 for(let stack=1;stack<=6;stack++){
  state=command(state,{action:'attack',actorId:'a',targetId:'a',moveId:id}).result.state;
  assert.equal(state.combatants.find(p=>p.id==='a').modifiers.filter(m=>m.kind===id).length,Math.min(stack,5),id+' stack cap');
  if(stack<6){state=command(state,{action:'end-turn',actorId:'a'}).result.state;state=command(state,{action:'end-turn',actorId:'b'}).result.state;}
 }
 assert.equal(state.combatants.find(p=>p.id==='a').pokemon.learnedMoves.find(m=>m.moveId===id).pp.remaining,4,id+' PP');
 state=command(state,{action:'end-turn',actorId:'a'}).result.state;state=command(state,{action:'end-turn',actorId:'b'}).result.state;
 if(id==='howl'){
  const baseline=create({a:{moves:['tackle']},b:{}});
  const plain=command(baseline,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{faces:[10,1]}).result.events.attackBreakdown.accuracy.modifier;
  const boosted=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{faces:[10,1]}).result.events.attackBreakdown.accuracy.modifier;
  assert.equal(boosted,plain+5,'Howl adds one to attack rolls per stack');
 }else{
  const below=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{faces:[14,1]}).result.events.attackBreakdown.accuracy.critical;
  const at=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{faces:[15,1,1]}).result.events.attackBreakdown.accuracy.critical;
  assert.equal(below,false,'Focus Energy capped threshold is 15');
  assert.equal(at,true,'Focus Energy expands critical range by five');
 }
}
console.log('Howl and Focus Energy: source-defined one-point stacks, cap five, PP use, attack bonus and critical threshold PASS');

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
