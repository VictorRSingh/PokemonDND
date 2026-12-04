const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const {weatherBallType}=require('../src/engine/core/environment.ts');
const {decideEnemy,executeEnemy}=require('../src/engine/core/combat-ai.ts');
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
assert.deepEqual(compiledDirectMoves['flying-press'],{range:5,type:'fighting',dice:['4d4','2d12','4d8','8d6'],flyingPress:true});
const flyingPress=(type,level=5)=>{
 const state=create({seed:73,initiative:[20,1],a:{species:'machop',level,moves:['flying-press']},b:{species:'snorlax'}});
 return command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'flying-press',damageTypeChoice:type},{policy:'hit'}).result;
};
const fighting=flyingPress('fighting'),flying=flyingPress('flying');
assert.equal(fighting.events.attackBreakdown.damage.typeMultiplier,2);
assert.equal(flying.events.attackBreakdown.damage.typeMultiplier,1);
assert(fighting.events.attackBreakdown.damage.subtotal>flying.events.attackBreakdown.damage.subtotal,'Fighting receives STAB; Flying does not');
const invalid=create({a:{species:'machop',moves:['flying-press']},b:{species:'snorlax'}});
assert.throws(()=>command(invalid,{action:'attack',actorId:'a',targetId:'b',moveId:'flying-press'}),/Choose Flying Press/);
const initialAIState=create({initiative:[1,20],a:{species:'snorlax'},b:{species:'machop',moves:['flying-press']}});
const aiState={...initialAIState,rules:{...initialAIState.rules,rollMode:'digital'}};
const decision=decideEnemy(aiState,registry,'b',{}, {minX:-30,maxX:40,minY:-30,maxY:40},'normal');
if(decision.kind==='attack'&&decision.moveId==='flying-press'){
 assert.equal(decision.damageTypeChoice,'fighting');
 assert.doesNotThrow(()=>executeEnemy(aiState,registry,'b',{},decision));
}
