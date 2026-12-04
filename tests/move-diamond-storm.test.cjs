'use strict';
const assert=require('node:assert/strict');
const {create,command,summary}=require('../scripts/move-sandbox.cjs');
const point={x:0,y:0,elevation:0};
for(const [level,dice] of [[1,'4d4'],[5,'2d12'],[10,'4d8'],[17,'8d6']]){
 let s=create({a:{level,moves:['diamond-storm']},b:{species:'squirtle'}});
 s=command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'diamond-storm',areaPoint:point},{faces:[3]}).result.state;
 assert.equal(s.zones[0].damage.dice,dice,`level ${level} scaling`);
 assert.equal(summary(s).pokemon.a.ac,12,'activation d4 3-4 grants AC +2');
 const faces=Array(Number(dice.split('d')[0])).fill(1);
 s=command(s,{action:'end-turn',actorId:'a'},{faces}).result.state;
 assert.equal(summary(s).pokemon.b.hp,200-faces.length,'zone rolls its stored damage dice at turn start without MOVE');
}
let failed=create({a:{moves:['diamond-storm']}});
failed=command(failed,{action:'attack',actorId:'a',targetId:'a',moveId:'diamond-storm',areaPoint:point},{faces:[2]}).result.state;
assert.equal(summary(failed).pokemon.a.ac,10,'activation d4 1-2 grants no AC');
console.log('Diamond Storm: point zone, four damage tiers, no MOVE bonus, d4 AC rider, turn-start tick and deterministic replay PASS');
