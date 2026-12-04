const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {decideEnemy}=require('../src/engine/core/combat-ai.ts');
const at=x=>({x,y:0,elevation:0});
const asleep=[{kind:'asleep',sourceId:'fixture',appliedRound:1,remainingRounds:3}];
const get=(s,id)=>s.combatants.find(p=>p.id===id);
for(const [tier,level] of [1,5,10,17].entries()){
 const state=create({a:{level,moves:[{id:'snore',pp:3}],position:at(-30),volatile:asleep},b:{position:at(0)},extra:[
  {id:'c',side:0,spec:{position:at(10)}},{id:'d',side:1,spec:{position:at(20)}},{id:'e',side:1,spec:{position:at(25)}}
 ],initiative:[20,10,5,2,1]});
 const result=command(state,{action:'attack',actorId:'a',targetId:'a',moveId:'snore'},{policy:'max'}).result;
 assert.ok(get(result.state,'a').currentHP<get(state,'a').currentHP,'the described radius includes the sleeping caster');
 for(const id of ['b','c','d'])assert.ok(get(result.state,id).currentHP<get(state,id).currentHP,`${id} is in range`);
 assert.equal(get(result.state,'e').currentHP,get(state,'e').currentHP,'creature beyond 50 feet is unaffected');
 assert.ok(get(result.state,'a').volatile.some(x=>x.kind==='asleep'),'Snore does not wake its user');
 assert.equal(get(result.state,'a').pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(result.state.turn.resources.actionAvailable,false);
}
const awake=create({a:{moves:['snore']},initiative:[20,1]});
assert.throws(()=>command(awake,{action:'attack',actorId:'a',targetId:'a',moveId:'snore'},{policy:'max'}),/Snore requires the user to be asleep/);
const {state:ai}=(()=>{const s=create({a:{moves:['snore'],volatile:asleep},b:{position:at(20)},extra:[{id:'c',side:1,spec:{position:at(25)}}],initiative:[20,10,2]});return {state:s};})();
const decision=decideEnemy(ai,registry,'a',{}, {minX:-30,maxX:60,minY:-30,maxY:30},'normal');
assert.equal(decision.kind,'attack');assert.equal(decision.moveId,'snore');
const noSnore=create({a:{volatile:asleep},b:{},initiative:[20,1]});
assert.notEqual(decideEnemy(noSnore,registry,'a',{}, {minX:-30,maxX:60,minY:-30,maxY:30},'normal').kind,'attack');
console.log('Snore: asleep-only activation, four tiered automatic area damage, caster/allies, range, sleep retention, PP and AI PASS');
