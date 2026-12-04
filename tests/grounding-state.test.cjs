const assert=require('node:assert/strict');
const {create,registry}=require('../scripts/move-sandbox.cjs');
const {isGrounded,isRaised,applyRaisedState,groundUntilNextTurn}=require('../src/engine/core/grounding.ts');
const {moveEffectiveness}=require('../src/engine/core/immunity-effects.ts');
const {environmentMultiplier}=require('../src/engine/core/environment.ts');

let state=create({a:{species:'rattata'},b:{species:'pidgey'}});
const caster=state.combatants.find(c=>c.id==='a');
let target=state.combatants.find(c=>c.id==='b');
const species=registry.getSpecies(target.pokemon.speciesId);
assert.equal(isRaised(state,target,registry),true);
assert.equal(isGrounded(state,target,registry),false);
assert.equal(moveEffectiveness(state,caster,target,'ground',species,registry),0);
const chargeState=applyRaisedState(target,caster.id,'fly',0,1);
assert.equal(chargeState.modifiers.find(m=>m.kind==='raised').moveId,'fly');
assert.equal(chargeState.modifiers.find(m=>m.kind==='raised').sourceId,caster.id);
assert.deepEqual(JSON.parse(JSON.stringify(chargeState)),chargeState);

target={...target,modifiers:[{kind:'grounded',sourceId:caster.id,moveId:'thousand-arrows',expiresRound:1,expiresOnTurn:true}]};
state={...state,combatants:state.combatants.map(c=>c.id===target.id?target:c)};
assert.equal(isRaised(state,target,registry),false);
assert.equal(isGrounded(state,target,registry),true);
assert.ok(moveEffectiveness(state,caster,target,'ground',species,registry)>0);
assert.equal(groundUntilNextTurn(target,caster.id,0,1).modifiers.find(m=>m.kind==='grounded').moveId,'thousand-arrows');
state={...state,rules:{...state.rules,terrain:true},environment:{weather:'clear',terrain:'electric',weatherUntil:0,terrainUntil:1000}};
assert.equal(environmentMultiplier(state,target,target,'electric',registry),1.3);

target={...target,modifiers:[{kind:'magnet-rise',expiresRound:10,expiresOnTurn:true}]};
state={...state,combatants:state.combatants.map(c=>c.id===target.id?target:c)};
assert.equal(isRaised(state,target,registry),true);
assert.equal(moveEffectiveness(state,caster,target,'ground',species,registry),0);
console.log('Grounding predicates and Flying/Magnet Rise immunity overrides PASS');
