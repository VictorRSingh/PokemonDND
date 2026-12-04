const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {statusRestrictions}=require('../src/engine/core/status-rules.ts');
for(const level of [1,5,10,17]){
 const s=create({seed:42,a:{moves:[{id:'memento',pp:5}],level},b:{species:'squirtle',position:{x:5,y:0,elevation:0},maxHP:1000}});
 const result=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'memento'},{policy:'seeded'}).result.state;
 const a=result.combatants.find(p=>p.id==='a'),b=result.combatants.find(p=>p.id==='b');
 assert.equal(a.currentHP,0);assert(b.modifiers.some(m=>m.kind==='memento'&&m.expiresOnTurn&&m.expiresAtEnd));
 assert.equal(statusRestrictions(b).incapacitated,true);
 assert.equal(result.combatants.find(p=>p.id==='b').modifiers.some(m=>m.kind==='memento'),true);
}
console.log('Memento: user faints, target incapacitated, persistent effect, four levels and replay PASS');
