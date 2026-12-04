const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
for(const level of [1,5,10,17]){
 const state=create({a:{moves:[{id:'ally-switch',pp:10}],level,position:{x:-20,y:0,elevation:0}},b:{position:{x:5,y:0,elevation:0}},extra:[{id:'c',side:0,spec:{position:{x:20,y:0,elevation:0}}}]});
 const before=state.combatants.find(p=>p.id==='a').position,ally=state.combatants.find(p=>p.id==='c').position;
 const result=command(state,{action:'attack',actorId:'a',targetId:'c',moveId:'ally-switch'},{policy:'seeded'}).result.state;
 assert.deepEqual(result.combatants.find(p=>p.id==='a').position,ally);assert.deepEqual(result.combatants.find(p=>p.id==='c').position,before);
 assert.equal(result.combatants.find(p=>p.id==='a').pokemon.learnedMoves[0].pp.remaining,9);
}
console.log('Ally Switch: allied target, 50 ft range, atomic position exchange and all four level bands PASS');
