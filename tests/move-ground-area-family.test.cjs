const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
for(const moveId of ['earthquake','magnitude'])for(const level of [1,5,10,17]){
 const state=create({a:{moves:[{id:moveId,pp:5}],level,scores:{str:30,dex:30},position:{x:0,y:0,elevation:0}},b:{species:'squirtle',scores:{dex:1},position:{x:5,y:0,elevation:0},maxHP:1000},rules:{battlefield:'grid'}});
 const result=command(state,{action:'attack',actorId:'a',targetId:'a',moveId},{policy:'seeded'}).result.state;
 const target=result.combatants.find(p=>p.id==='b');
 assert(target.currentHP<1000,moveId+' damages targets');
 if(moveId==='earthquake'){
  assert(target.modifiers.some(m=>m.kind==='prone'),'failed DEX save is knocked prone');
  assert.equal(result.battlefieldTerrain['0,0'],'difficult');assert.equal(result.battlefieldTerrain['5,0'],'difficult');
 }
 assert.equal(state.battlefieldTerrain,undefined);
}
{
 const scenario=(dex,modifiers=[],seed=3)=>create({seed,a:{moves:[{id:'earthquake',pp:5}],scores:{str:30,dex:30},position:{x:0,y:0,elevation:0}},b:{species:'squirtle',scores:{dex},modifiers,position:{x:5,y:0,elevation:0},maxHP:1000},rules:{battlefield:'grid'}});
 const damage=s=>1000-command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'earthquake'},{policy:'seeded'}).result.state.combatants.find(p=>p.id==='b').currentHP;
 const failed=damage(scenario(1)),saved=damage(scenario(30)),dig=damage(scenario(1,[{kind:'move-charge',moveId:'dig',amount:1,expiresRound:2}]));
 assert(saved<failed,'successful save halves Earthquake damage');assert(dig>failed,'Dig stage takes double Earthquake damage');
const digStage=(amount)=>create({
 a:{moves:['earthquake'],position:{x:0,y:0,elevation:0}},
 b:{species:'squirtle',scores:{dex:1},maxHP:1000,position:{x:5,y:0,elevation:0},modifiers:[{kind:'phase-charge',moveId:'dig',amount,expiresRound:2}]},
 rules:{battlefield:'grid'}
});
const underground=command(digStage(0),{action:'attack',actorId:'a',targetId:'a',moveId:'earthquake'},{policy:'min'}).result.state;
const reappearing=command(digStage(1),{action:'attack',actorId:'a',targetId:'a',moveId:'earthquake'},{policy:'min'}).result.state;
assert(1000-underground.combatants.find(p=>p.id==='b').currentHP>1000-reappearing.combatants.find(p=>p.id==='b').currentHP,'the invulnerable Dig stage takes double damage');
const burrowed=create({a:{moves:['earthquake']},b:{species:'squirtle',maxHP:1000,modifiers:[{kind:'burrowed',expiresRound:99}]}});
const surface=create({a:{moves:['earthquake']},b:{species:'squirtle',maxHP:1000}});
assert.throws(()=>command(burrowed,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{policy:'hit'}),/No eligible target/);
const earthHit=command(burrowed,{action:'attack',actorId:'a',targetId:'a',moveId:'earthquake'},{policy:'min'}).result.state;
const surfaceHit=command(surface,{action:'attack',actorId:'a',targetId:'a',moveId:'earthquake'},{policy:'min'}).result.state;
assert.equal(1000-earthHit.combatants.find(p=>p.id==='b').currentHP,2*(1000-surfaceHit.combatants.find(p=>p.id==='b').currentHP),'generic burrowed targets are attackable by Earthquake for double damage');
}
for(const [level,count,sides] of [[1,4,4],[5,2,12],[10,4,8],[17,8,6]]){
 const state=create({a:{level,moves:['earthquake']},b:{maxHP:500}});
 const attack={action:'attack',actorId:'a',targetId:'a',moveId:'earthquake'};
 const result=command(state,attack,{faces:[20,1,...Array(count).fill(sides)]}).result.state;
 assert.equal(result.combatants.find(c=>c.id==='b').currentHP,500-count*sides);
 assert.equal(result.combatants.find(c=>c.id==='b').modifiers.some(m=>m.kind==='prone'),true);
}
console.log('Earthquake and Magnitude: area saves/damage at four levels; Earthquake prone and persistent difficult terrain PASS');
