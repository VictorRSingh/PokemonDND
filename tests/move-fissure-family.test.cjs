const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
for(const level of [1,5,10,17]){
 const s=create({seed:42,a:{moves:[{id:'fissure',pp:5}],level},b:{species:'squirtle',level:1,position:{x:5,y:0,elevation:0},maxHP:100},rules:{battlefield:'grid'}});
 const r=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'fissure'},{policy:'max'}).result.state;
 assert.equal(r.combatants.find(p=>p.id==='b').currentHP,0);
 assert.equal(r.battlefieldTerrain['5,0'],'difficult');assert.equal(r.battlefieldTerrain['25,0'],'difficult');
}
{
 const s=create({a:{moves:[{id:'fissure',pp:5}],level:1},b:{species:'squirtle',level:1,maxHP:100}});
 const r=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'fissure'},{policy:'min'}).result.state;
 assert.equal(r.combatants.find(p=>p.id==='b').currentHP,100);assert.equal(r.battlefieldTerrain,undefined);
}
{
 const s=create({a:{moves:[{id:'fissure',pp:5}],level:1},b:{species:'squirtle',level:11,maxHP:100}});
 const r=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'fissure'},{policy:'max'}).result.state;
 assert.equal(r.combatants.find(p=>p.id==='b').currentHP,100);assert.equal(r.battlefieldTerrain,undefined);
}
{
 const s=create({a:{moves:[{id:'fissure',pp:5}],level:1},b:{species:'squirtle',level:1,maxHP:100,modifiers:[{kind:'raised',sourceId:'b',moveId:'fixture',expiresRound:99}]},rules:{battlefield:'grid'}});
 const r=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'fissure'},{policy:'max'}).result.state;
 assert.equal(r.combatants.find(p=>p.id==='b').currentHP,100);assert.equal(r.battlefieldTerrain,undefined);
}
{
 const s=create({a:{moves:[{id:'fissure',pp:5}],level:1},b:{species:'squirtle',level:1,maxHP:100,speed:{flying:20}}});
 const r=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'fissure'},{policy:'max'}).result.state;
 assert.equal(r.combatants.find(p=>p.id==='b').currentHP,100,'any flying speed avoids Fissure even when species has no Flying type');
}
console.log('Fissure: natural 20, level cutoff, raised-target exclusion, 20 ft terrain, four levels and replay PASS');
