const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const get=(state,id)=>state.combatants.find(p=>p.id===id);
for(const [moveId,sign] of [['return',1],['frustration',-1]]){
 for(const level of [1,5,10,17]){
  const base=create({a:{moves:[{id:moveId,pp:4}],level,loyalty:0},b:{},initiative:[20,1]});
  const favored=create({a:{moves:[{id:moveId,pp:4}],level,loyalty:sign*3},b:{},initiative:[20,1]});
  const normal=command(base,{action:'attack',actorId:'a',targetId:'b',moveId},{policy:'hit'}).result;
  const extra=command(favored,{action:'attack',actorId:'a',targetId:'b',moveId},{policy:'hit'}).result;
  assert.equal(extra.events.attackBreakdown.accuracy.modifier-normal.events.attackBreakdown.accuracy.modifier,3,moveId+' adds three loyalty levels to attack');
  assert.equal(extra.events.attackBreakdown.damage.rolls[0].modifier-normal.events.attackBreakdown.damage.rolls[0].modifier,3,moveId+' adds three loyalty levels to damage');
  assert.equal(get(extra.state,'a').pokemon.learnedMoves[0].pp.remaining,3);
  assert.equal(extra.state.turn.resources.actionAvailable,false);
  const opposite=command(create({a:{moves:[moveId],level,loyalty:-sign*3},b:{},initiative:[20,1]}),{action:'attack',actorId:'a',targetId:'b',moveId},{policy:'hit'}).result;
  assert.equal(opposite.events.attackBreakdown.accuracy.modifier,normal.events.attackBreakdown.accuracy.modifier,moveId+' ignores opposite-sign loyalty');
 }
}
console.log('Return and Frustration: positive/negative Loyalty Chart bonuses, four damage tiers, PP and action costs PASS');
