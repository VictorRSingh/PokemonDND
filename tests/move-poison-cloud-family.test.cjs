const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {compiledAreaMoves}=require('../src/engine/core/compiled-area-moves.ts');
const {activePoisonClouds}=require('../src/engine/core/area-moves.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');

const at=(x,y=0)=>({x,y,elevation:0});
const pokemon=(state,id)=>state.combatants.find(p=>p.id===id);
const actorId=s=>s.initiative[s.turn.slotIndex].combatantIds[0];
const end=(s,faces=[])=>command(s,{action:'end-turn',actorId:actorId(s)},{faces}).result;
const center=at(20);
const cast=(state,moveId)=>command(state,{action:'attack',actorId:'a',targetId:'a',moveId,areaPoint:center}).result.state;
for(const moveId of ['poison-gas','smog']){
 for(const [tier,level] of [1,5,10,17].entries()){
  const state=create({a:{level,moves:[{id:moveId,pp:3}]},b:{position:at(20),maxHP:500}});
  const cloud=cast(state,moveId);
  assert.equal(pokemon(cloud,'b').currentHP,500);
  assert.equal(pokemon(cloud,'a').pokemon.learnedMoves[0].pp.remaining,2);
  assert.equal(activePoisonClouds(cloud).length,1);
  const rule=compiledAreaMoves[moveId];
  const [count,sides]=rule.dice[tier].split('d').map(Number);
  const spec=registry.getSpecies('squirtle');
  const stats=getMoveStats(level,pokemon(cloud,'a').abilityScores,registry.getMove(moveId).movePower,registry.getSpecies('exeggcute').types,'poison');
  const conBonus=spec.savingThrows.includes('con')?2:0;
  for(const face of [stats.saveDC-conBonus-5,stats.saveDC-conBonus-4,20]){
   const result=end(cloud,[face,...Array(count).fill(sides)]);
   const target=pokemon(result.state,'b');
   const poisoned=face!==20&&(moveId==='smog'||face===stats.saveDC-conBonus-5);
   const damage=count*sides+stats.damageBonus;
   assert.equal(target.nonvolatile?.kind,poisoned?'poisoned':undefined);
   assert.equal(target.currentHP,500-(moveId==='poison-gas'&&face===20?Math.floor(damage/2):damage));
  }
  if(moveId==='poison-gas'){
   const cancelled=command(cloud,{action:'end-concentration',actorId:'a'}).result.state;
   assert.equal(activePoisonClouds(cancelled).length,0);
   assert.equal(pokemon(end(cancelled).state,'b').currentHP,500);
  }
 }
}

const state=create({a:{moves:['smog']},b:{position:at(20),moves:['water-gun']},rules:{opportunityAttacks:false}});
const cloud=cast(state,'smog');
const victim=end(cloud,[20,1]).state;
const walked=command(victim,{action:'move',actorId:'b',path:[at(25)]}).result.state;
assert.equal(walked.turn.movementRemaining.b,victim.turn.movementRemaining.b-10);
const attack=command(walked,{action:'attack',actorId:'b',targetId:'a',moveId:'water-gun'},{faces:[18,16,2]}).result;
assert.equal(attack.events.attackBreakdown.accuracy.condition,'disadvantage');
const expired=end(attack.state).state;
assert.equal(activePoisonClouds(expired).length,0);
assert.deepEqual(expired.poisonClouds,[]);
console.log('Poison Gas and Smog: delayed turns, four tiers, save margins, concentration, difficult terrain, disadvantage and replay PASS');
