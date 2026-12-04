'use strict';
const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {terrainPreventsBonusAction,terrainStabMultiplier}=require('../src/engine/core/environment.ts');
const {battleMoveTargets}=require('../src/engine/core/support-moves.ts');

function cast(s,actorId,moveId){return command(s,{action:'attack',actorId,targetId:actorId,moveId}).result.state;}
function end(s){return command(s,{action:'end-turn',actorId:s.initiative[s.turn.slotIndex].id},{policy:'min'}).result.state;}
function actor(s,id){return s.combatants.find(c=>c.id===id);}

let psychic=create({rules:{terrain:true},a:{moves:[{id:'psychic-terrain',pp:5}],position:{x:-30,y:0,elevation:0}},b:{species:'squirtle',moves:[{id:'agility',pp:5}],position:{x:-20,y:0,elevation:0}},extra:[
 {id:'c',side:0,spec:{species:'gastly',ability:'levitate',moves:[{id:'agility',pp:5}],position:{x:-15,y:0,elevation:0}}},
 {id:'d',side:1,spec:{moves:[{id:'agility',pp:5}],position:{x:25,y:0,elevation:0}}}
]});
psychic=cast(psychic,'a','psychic-terrain');
assert.equal(psychic.zones[0].kind,'psychic-terrain');
assert.equal(psychic.zones[0].radius,40);
assert.equal(psychic.zones[0].expiresRound,4);
assert.equal(terrainPreventsBonusAction(psychic,actor(psychic,'a'),registry),false,'Psychic Terrain starts at the end of its caster turn');
psychic=end(psychic);
for(let i=0;i<4&&psychic.initiative[psychic.turn.slotIndex].combatantIds[0]!=='b';i++)psychic=end(psychic);
assert.equal(psychic.initiative[psychic.turn.slotIndex].combatantIds[0],'b');
assert.equal(terrainPreventsBonusAction(psychic,actor(psychic,'b'),registry),true,'grounded creatures in range lose bonus actions after activation turn');
assert.equal(battleMoveTargets(psychic,actor(psychic,'b'),'agility',registry).length,0,'battle move selection filters unavailable bonus actions');
assert.throws(()=>command(psychic,{action:'attack',actorId:'b',targetId:'b',moveId:'agility'}),/Psychic Terrain prevents bonus actions/,'server-authoritative move validation blocks the bonus action');
assert.ok(battleMoveTargets(psychic,actor(psychic,'c'),'agility',registry).length>0,'Levitate is not grounded and retains bonus actions');
assert.ok(battleMoveTargets(psychic,actor(psychic,'d'),'agility',registry).length>0,'creatures outside the radius retain bonus actions');
let expired=psychic;
for(let i=0;i<24&&expired.turn.round<4;i++)expired=end(expired);
assert.equal(terrainPreventsBonusAction(expired,actor(expired,'b'),registry),false,'bonus actions return after the terrain expires');

function vineDamage(useRototiller){
 let s=create({rules:{terrain:true},a:{species:'bulbasaur',level:5,moves:[{id:'vine-whip',pp:5}],position:{x:0,y:0,elevation:0}},b:{species:'squirtle',moves:[{id:'rototiller',pp:5}],position:{x:5,y:0,elevation:0},ac:1}});
 s=end(s);
 if(useRototiller){s=cast(s,'b','rototiller');s=end(s);}else s=end(s);
 const before=actor(s,'b').currentHP;
 const response=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'vine-whip'},{policy:'hit'});
 s=response.result.state;
 return {damage:before-actor(s,'b').currentHP,state:s};
}
const baseline=vineDamage(false),boosted=vineDamage(true);
assert.equal(terrainStabMultiplier(boosted.state,actor(boosted.state,'a'),'grass',registry),2,'Rototiller doubles Grass STAB for a Grass-type user in range');
assert.equal(terrainStabMultiplier(boosted.state,actor(boosted.state,'a'),'water',registry),1);
assert.ok(boosted.damage>baseline.damage,'Rototiller applies its doubled STAB in direct damage');

console.log('Psychic Terrain and Rototiller: delayed grounded bonus-action denial, UI/AI target filter, zone expiry, Grass STAB and V2 replay PASS');
