const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {decideEnemy}=require('../src/engine/core/combat-ai.ts');
const at=x=>({x,y:0,elevation:0});
const get=(s,id)=>s.combatants.find(p=>p.id===id);
const use=(s,targetId,options={})=>command(s,{action:'attack',actorId:'a',targetId,moveId:'pollen-puff'},options).result;
for(const [tier,level] of [1,5,10,17].entries()){
 const state=create({a:{level,moves:[{id:'pollen-puff',pp:3}],position:at(0)},b:{position:at(5)},extra:[{id:'c',side:0,spec:{hp:100,maxHP:200,position:at(10)}}],initiative:[20,10,1]});
 const healed=use(state,'c',{policy:'max'});
 assert.ok(get(healed.state,'c').currentHP>100,'an ally is healed on a hit');
 assert.equal(get(healed.state,'b').currentHP,200,'the unselected enemy is unaffected');
 assert.match(healed.message,/restored .* HP from Pollen Puff/);
 assert.equal(get(healed.state,'a').pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(healed.state.turn.resources.actionAvailable,false);
 const hurt=use(state,'b',{policy:'max'});
 assert.ok(get(hurt.state,'b').currentHP<200,'an enemy takes Bug damage');
 assert.equal(get(hurt.state,'c').currentHP,100);
}
const misses=create({a:{moves:[{id:'pollen-puff',pp:3}]},b:{ac:40},extra:[{id:'c',side:0,spec:{hp:100,position:at(10)}}],initiative:[20,10,1]});
const miss=use(misses,'c',{faces:[1]});assert.equal(get(miss.state,'c').currentHP,100);assert.equal(get(miss.state,'a').pokemon.learnedMoves[0].pp.remaining,2);
assert.throws(()=>use(create({a:{moves:['pollen-puff']},b:{position:at(35)},initiative:[20,1]}),'b',{policy:'max'}),/Target out of range/);
const aiState=create({a:{moves:['pollen-puff'],position:at(0)},b:{position:at(20)},extra:[{id:'c',side:0,spec:{hp:100,maxHP:200,position:at(25)}}],initiative:[20,10,1]});
const decision=decideEnemy(aiState,registry,'a',{}, {minX:-30,maxX:40,minY:-30,maxY:40},'normal');
assert.equal(decision.moveId,'pollen-puff');assert.equal(decision.targetId,'c','AI prefers healing a substantially wounded ally');
console.log('Pollen Puff: four damage tiers, ally healing on attack hit, enemy damage, miss, range, PP/action and AI support targeting PASS');
