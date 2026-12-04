const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const {weatherBallType}=require('../src/engine/core/environment.ts');
const actor=(s,id)=>s.combatants.find(c=>c.id===id);
assert.deepEqual(compiledDirectMoves.lunge,{range:15,type:'water',dice:['2d6','2d8','4d6','6d6'],timedHit:'attack-disadvantage',timedThreshold:15,timedOnRoll:true});
assert.equal(registry.getMove('lunge').range,'15ft');
for(const level of [1,5,10,17]){
 const missed=create({a:{level,moves:['lunge']},b:{ac:30}});
 const natural15=command(missed,{action:'attack',actorId:'a',targetId:'b',moveId:'lunge'},{faces:[15],policy:'hit'}).result.state;
 assert(actor(natural15,'b').modifiers.some(m=>m.kind==='attack-disadvantage'),'natural 15 applies penalty on a miss at level '+level);
 const natural14=create({a:{level,moves:['lunge']},b:{ac:30}});
 const below=command(natural14,{action:'attack',actorId:'a',targetId:'b',moveId:'lunge'},{faces:[14],policy:'hit'}).result.state;
 assert(!actor(below,'b').modifiers?.some(m=>m.kind==='attack-disadvantage'),'natural 14 does not apply penalty at level '+level);
 const hit=create({a:{level,moves:['lunge']},b:{ac:10}});
 const qualifyingHit=command(hit,{action:'attack',actorId:'a',targetId:'b',moveId:'lunge'},{faces:[15],policy:'hit'}).result.state;
 assert(actor(qualifyingHit,'b').modifiers.some(m=>m.kind==='attack-disadvantage'),'natural 15 applies penalty on a hit at level '+level);
}
const weatherTypes={clear:'normal',sun:'fire',rain:'water',sandstorm:'rock',hail:'ice',snow:'ice'};
for(const [weather,type] of Object.entries(weatherTypes)){
 assert.equal(weatherBallType(weather),type);
 const state=create({rules:{weather:true},environment:{weather,weatherUntil:10,terrain:'none',terrainUntil:0},a:{level:10,moves:['weather-ball']},b:{species:'bulbasaur'}});
 const result=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'weather-ball'},{policy:'hit'}).result;
 const expectedMultiplier=type==='fire'||type==='ice'?2:type==='water'?.5:1;
 assert.equal(result.events.attackBreakdown.damage.typeMultiplier,expectedMultiplier,'dynamic effectiveness for '+weather);
}
