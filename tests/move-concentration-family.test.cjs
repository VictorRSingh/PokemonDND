const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {isRaised}=require('../src/engine/core/grounding.ts');
for(const level of [1,5,10,17]){
 const s=create({a:{moves:[{id:'telekinesis',pp:3}],level},b:{species:'pidgey'}});
 const failed=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'telekinesis'},{policy:'miss'}).result.state;
 const target=failed.combatants.find(p=>p.id==='b'),caster=failed.combatants.find(p=>p.id==='a');
 assert(target.modifiers.some(m=>m.kind==='grapple'&&m.moveId==='telekinesis'));assert(target.modifiers.some(m=>m.kind==='restrain'&&m.moveId==='telekinesis'));assert(isRaised(failed,target,require('../scripts/move-sandbox.cjs').registry));assert(caster.modifiers.some(m=>m.kind==='telekinesis'&&m.targetId==='b'));
 const ended=command(failed,{action:'end-concentration',actorId:'a'},{policy:'seeded'}).result.state;
 assert.equal(ended.combatants.find(p=>p.id==='b').modifiers.some(m=>['grapple','restrain','raised'].includes(m.kind)&&m.moveId==='telekinesis'),false);
 const resisted=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'telekinesis'},{policy:'max'}).result.state;
 assert.equal((resisted.combatants.find(p=>p.id==='b').modifiers??[]).some(m=>m.kind==='grapple'),false);
 assert.equal((resisted.combatants.find(p=>p.id==='a').modifiers??[]).some(m=>m.kind==='telekinesis'),false);
}
console.log('Telekinesis: CON save pass/fail, linked grapple/restraint/raised state, concentration interruption cleanup and levels 1/5/10/17 PASS');
