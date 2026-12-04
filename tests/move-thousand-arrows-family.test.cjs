const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {isGrounded}=require('../src/engine/core/grounding.ts');
for(const level of [1,5,10,17]){
 const s=create({seed:level,a:{moves:[{id:'thousand-arrows',pp:5}],level,scores:{str:30}},b:{species:'pidgey',level:1,position:{x:10,y:0,elevation:0},scores:{dex:1},maxHP:1000,modifiers:[{kind:'raised',sourceId:'b',moveId:'fly',expiresRound:99}]},rules:{battlefield:'grid'}});
 const r=command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'thousand-arrows',areaPoint:{x:10,y:0,elevation:0}},{policy:'min'}).result.state;
 const b=r.combatants.find(p=>p.id==='b');assert(b.currentHP<1000);assert.equal(b.modifiers.some(m=>m.kind==='grounded'&&m.moveId==='thousand-arrows'),true);assert.equal(isGrounded(r,b),true);
}
{
 const s=create({a:{moves:[{id:'thousand-arrows',pp:5}],level:1,scores:{str:30}},b:{species:'pidgey',position:{x:10,y:0,elevation:0},scores:{dex:30},maxHP:1000},rules:{battlefield:'grid'}});
 const r=command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'thousand-arrows',areaPoint:{x:10,y:0,elevation:0}},{policy:'max'}).result.state;
 const b=r.combatants.find(p=>p.id==='b');assert(b.currentHP<1000);assert.equal(!!b.modifiers?.some(m=>m.kind==='grounded'),false);
}
console.log('Thousand Arrows: airborne Ground immunity exception, area saves, failed-save grounding and four levels PASS');

