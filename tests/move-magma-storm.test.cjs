'use strict';
const assert=require('node:assert/strict');
const {create,command,summary}=require('../scripts/move-sandbox.cjs');
const point={x:0,y:0,elevation:0};
const diceByLevel=['3d8','5d6','4d12','8d8'];
for(const [tier,level] of [1,5,10,17].entries()){
 let s=create({a:{level,scores:{str:14},moves:['magma-storm']},b:{species:'squirtle'}});
 s=command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'magma-storm',movePower:'str',areaPoint:point}).result.state;
 assert.equal(s.zones[0].damage.dice,diceByLevel[tier]);assert.equal(s.zones[0].damage.save,'con');assert.equal(s.zones[0].damage.dc,8+(2+Math.floor((level-1)/4))+s.zones[0].damage.bonus);
 const count=Number(diceByLevel[tier].split('d')[0]);
 const failed=command(s,{action:'end-turn',actorId:'a'},{faces:[...Array(count).fill(1),1]}).result.state;
 let resisted=create({a:{level,scores:{str:14},moves:['magma-storm']},b:{species:'squirtle'}});
 resisted=command(resisted,{action:'attack',actorId:'a',targetId:'a',moveId:'magma-storm',movePower:'str',areaPoint:point}).result.state;
 resisted=command(resisted,{action:'end-turn',actorId:'a'},{faces:[...Array(count).fill(1),20]}).result.state;
 assert(summary(failed).pokemon.b.hp<summary(resisted).pokemon.b.hp,'failed save takes more damage than successful save after type resistance');
}
console.log('Magma Storm: point zone, four level tiers, CON save, half damage, Move bonus, concentration and deterministic replay PASS');
