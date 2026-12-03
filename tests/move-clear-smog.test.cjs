const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

const initial=create({a:{moves:['clear-smog']},b:{modifiers:[
 {kind:'bulk-up-ac',expiresRound:10},{kind:'acid-spray',amount:1,expiresRound:10},
 {kind:'restrain',sourceId:'a',moveId:'web',expiresRound:10}
],volatile:[{kind:'confused',sourceId:'a',appliedRound:1,remainingRounds:2}]},initiative:[20,1]});
const hit=command(initial,{action:'attack',actorId:'a',targetId:'b',moveId:'clear-smog'},{policy:'max'});
assert.equal(hit.result.events.attackBreakdown.accuracy.hit,true);
assert.deepEqual(hit.result.state.combatants.find(p=>p.id==='b').modifiers.map(m=>m.kind),['restrain']);
assert.equal(hit.result.state.combatants.find(p=>p.id==='b').volatile[0].kind,'confused');
assert.equal(hit.result.state.combatants.find(p=>p.id==='a').pokemon.learnedMoves[0].pp.remaining,9);

const miss=command(initial,{action:'attack',actorId:'a',targetId:'b',moveId:'clear-smog'},{policy:'miss'});
assert.deepEqual(miss.result.state.combatants.find(p=>p.id==='b').modifiers.map(m=>m.kind),['bulk-up-ac','acid-spray','restrain']);
console.log('Clear Smog clears stat modifiers only on a hit; unrelated restraint and status remain.');
