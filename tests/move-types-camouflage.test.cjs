const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {effectiveDefensivePokemonTypes,effectivePokemonTypes}=require('../src/engine/core/effective-types.ts');
const actor=(s,id)=>s.combatants.find(c=>c.id===id);
const make=()=>create({seed:37,initiative:[20,1],a:{species:'bulbasaur',level:5,moves:['camouflage','water-gun']},b:{species:'charmander',moves:['ember']}});
const initial=make();
assert.throws(()=>command(initial,{action:'attack',actorId:'a',targetId:'a',moveId:'camouflage'}),/Choose a defensive type/);
const changed=command(initial,{action:'attack',actorId:'a',targetId:'a',moveId:'camouflage',defensiveTypeChoice:'water'}).result.state;
assert.deepEqual(effectiveDefensivePokemonTypes(actor(changed,'a'),registry.getSpecies('bulbasaur').types),['water']);
assert.deepEqual(effectivePokemonTypes(actor(changed,'a'),registry.getSpecies('bulbasaur').types),['grass','poison'],'Camouflage only changes defensive typing');
assert.equal(changed.turn.resources.actionAvailable,false);
assert.equal(actor(changed,'a').pokemon.learnedMoves.find(m=>m.moveId==='camouflage').pp.remaining,9);
const end=(state,actorId)=>command(state,{action:'end-turn',actorId}).result.state;
const types=state=>effectiveDefensivePokemonTypes(actor(state,'a'),registry.getSpecies('bulbasaur').types);
const enemyTurn=end(changed,'a');
for(const [save,expected] of [[1,['grass','poison']],[20,['water']]]){
 const hit=command(enemyTurn,{action:'attack',actorId:'b',targetId:'a',moveId:'ember'},{faces:[18,4,save]}).result;
 assert.equal(hit.events.attackBreakdown.damage.typeMultiplier,0.5);
 assert.deepEqual(types(hit.state),expected);
}
let round=end(enemyTurn,'b');
assert.deepEqual(types(round),['water']);
const cancelled=command(round,{action:'end-concentration',actorId:'a'}).result.state;
assert.deepEqual(types(cancelled),['grass','poison']);
while(round.turn.round<11)round=end(end(round,'a'),'b');
assert.deepEqual(types(round),['grass','poison']);
assert.throws(()=>command(make(),{action:'attack',actorId:'a',targetId:'a',moveId:'camouflage',defensiveTypeChoice:'typeless'}),/Invalid defensive type choice/);
console.log('Camouflage: chosen defensive typing, unchanged offensive typing, concentration interruption, duration, PP and replay PASS');
