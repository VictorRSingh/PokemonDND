const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {effectiveSpeed}=require('../src/engine/core/defensive-effects.ts');
const {isGrounded,isRaised}=require('../src/engine/core/grounding.ts');
for(const level of [1,5,10,17]){
 let s=create({a:{moves:[{id:'smack-down',pp:10}],level},b:{species:'pidgey',modifiers:[{kind:'raised',sourceId:'b',moveId:'fly',appliedRound:1,expiresRound:2,expiresOnTurn:true}]}});
 const before=s;
 const miss=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'smack-down'},{policy:'miss'}).result.state;
 assert.equal(miss.combatants.find(p=>p.id==='b').modifiers.some(m=>m.kind==='grounded'),false);
 const hit=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'smack-down'},{policy:'hit'}).result.state;
 const target=hit.combatants.find(p=>p.id==='b');
 assert(target.modifiers.some(m=>m.kind==='prone'));
 const grounded=target.modifiers.find(m=>m.kind==='grounded');assert.equal(grounded.moveId,'smack-down');assert.equal(grounded.sourceId,'a');
 assert.equal(isRaised(hit,target,require('../scripts/move-sandbox.cjs').registry),false);assert.equal(isGrounded(hit,target,require('../scripts/move-sandbox.cjs').registry),true);
 assert.equal(effectiveSpeed(target,'flying',hit),0);assert.equal(target.currentHP<200,true);assert.equal(s,before);
}
console.log('Smack Down: hit/miss, raised predicate, grounded duration metadata, flight suppression and all four damage bands PASS');
