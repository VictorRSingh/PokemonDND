const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

for(const [level,count,sides] of [[1,2,8],[5,2,10],[10,3,10],[17,4,12]]){
 const state=create({a:{moves:['high-horsepower'],level},initiative:[20,1]});
 const result=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'high-horsepower'},{policy:'max'}).result;
 assert.equal(result.events.attackBreakdown.accuracy.hit,true);
 assert.equal(result.events.attackBreakdown.accuracy.critical,true);
 assert.equal(result.events.attackBreakdown.damage.rolls[0].faces.length,count*2,'critical doubles the reconciled damage dice');
 assert.equal(result.events.attackBreakdown.damage.rolls[0].sides,sides);
 assert.equal(result.state.combatants.find(p=>p.id==='a').pokemon.learnedMoves[0].pp.remaining,4);
 const miss=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'high-horsepower'},{policy:'miss'}).result;
 assert.equal(miss.events.attackBreakdown.accuracy.hit,false);
 assert.equal(miss.events.attackBreakdown.damage,undefined);
}
console.log('High Horsepower: source-reconciled four-tier Ground damage, critical dice, PP and miss behavior PASS');
