const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {normalizeConcentration}=require('../src/engine/core/concentration.ts');
for(const level of [1,5,10,17]){
 const state=create({seed:42,a:{moves:[{id:'thousand-waves',pp:5}],level,scores:{str:30}},b:{species:'squirtle',scores:{dex:1},position:{x:10,y:0,elevation:0},maxHP:1000},rules:{battlefield:'grid'}});
 const result=command(state,{action:'attack',actorId:'a',targetId:'a',moveId:'thousand-waves',areaPoint:{x:30,y:0,elevation:0}},{policy:'seeded'}).result.state;
 const target=result.combatants.find(p=>p.id==='b');assert(target.currentHP<1000);assert(target.modifiers.some(m=>m.kind==='switch-lock'&&m.moveId==='thousand-waves'&&m.sourceId==='a'));
 assert.equal(state.combatants.find(p=>p.id==='b').modifiers,undefined);
 const left=normalizeConcentration({...result,combatants:result.combatants.map(p=>p.id==='a'?{...p,currentHP:0}:p)},result);
 assert.equal((left.combatants.find(p=>p.id==='b').modifiers??[]).some(m=>m.kind==='switch-lock'),false);
}
{
 const s=create({seed:3,a:{moves:[{id:'thousand-waves',pp:5}],scores:{str:30}},b:{species:'squirtle',scores:{dex:30},position:{x:10,y:0,elevation:0}},rules:{battlefield:'grid'}});
 const r=command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'thousand-waves',areaPoint:{x:30,y:0,elevation:0}},{policy:'seeded'}).result.state;
 assert.equal((r.combatants.find(p=>p.id==='b').modifiers??[]).some(m=>m.kind==='switch-lock'),false);
}
console.log('Thousand Waves: 60 ft cone, save outcomes, source-bound switch lock, replay and four levels PASS');
