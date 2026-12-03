const assert=require('node:assert/strict');
const {create,command,summary,registry}=require('../scripts/move-sandbox.cjs');
const {environmentAt}=require('../src/engine/core/environment.ts');
const {concentrationAdvantage}=require('../src/engine/core/concentration.ts');
const {damageAfterDefense,effectiveSpeed}=require('../src/engine/core/defensive-effects.ts');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const attack=(s,id,faces=[],actorId='a',targetId='a')=>command(s,{action:'attack',actorId,targetId,moveId:id},{faces}).result.state;
const end=(s,id,faces=[])=>command(s,{action:'end-turn',actorId:id},{faces}).result.state;
const env=w=>({weather:w,weatherUntil:10,terrain:'none',terrainUntil:0});
for(const [i,level] of [1,5,10,17].entries()){
 let s=create({a:{level,moves:['stockpile','spit-up','swallow'],hp:100}});
 for(let k=0;k<4;k++){s=attack(s,'stockpile');assert.equal(summary(s).pokemon.a.ac,10+Math.min(k+1,3));s=end(end(s,'a'),'b');}
 const count=[1,1,2,4][i],rolls=Array(count*3).fill(2);
 let spit=attack(s,'spit-up',[19,...rolls],'a','b');assert.equal(summary(spit).pokemon.b.hp,200-count*6);assert.equal(summary(spit).pokemon.a.ac,10);
 let heal=attack(s,'swallow',rolls);assert.equal(summary(heal).pokemon.a.hp,100+count*6);assert.equal(summary(heal).pokemon.a.ac,10);
 let miss=attack(s,'spit-up',[1],'a','b');assert.equal(summary(miss).pokemon.a.ac,10);
 for(const id of ['spit-up','swallow'])assert.throws(()=>attack(create({a:{moves:[id]}}),id,[],'a',id==='swallow'?'a':'b'),/Stockpile required/);
 for(const [id,dice] of [['heal-order',[4,3,5,8]],['rest',[4,6,8,8]]]){
 let h=create({a:{level,moves:[id],hp:50}});h=attack(h,id,Array(dice[i]).fill(2));assert.equal(summary(h).pokemon.a.hp,50+dice[i]*2);
 if(id==='rest')assert.deepEqual(summary(h).pokemon.a.volatile,['asleep']);
 }
}
for(const [id,weather] of [['rain-dance','rain'],['sunny-day','sun']]){
 let s=create({a:{moves:[id]},rules:{weather:true}});s=attack(s,id);assert.equal(environmentAt(s).weather,weather);
 for(let i=1;i<=5;i++){s=end(end(s,'a'),'b');assert.equal(environmentAt(s).weather,i===5?'clear':weather);}
}
let s=create({a:{moves:['geomancy','tackle']}});s=attack(s,'geomancy');assert.equal(summary(s).pokemon.a.speed,30);assert.deepEqual(concentrationAdvantage(s.combatants.find(c=>c.id==='a'),'save'),['Geomancy']);s=end(end(s,'a'),'b');const hit=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{faces:[1,19,2]});assert.equal(hit.result.events.attackBreakdown.accuracy.condition,'advantage');s=hit.result.state;s=end(end(s,'a'),'b');s=end(end(s,'a'),'b');assert.equal(summary(s).pokemon.a.speed,20);
s=create({a:{moves:['kinesis'],speed:{walking:20,swimming:10,flying:10}},b:{moves:['water-gun','tackle']}});s=attack(s,'kinesis');const p=s.combatants.find(c=>c.id==='a');assert.equal(summary(s).pokemon.a.speed,40);assert.equal(effectiveSpeed(p,'swimming',s),30);assert.equal(effectiveSpeed(p,'flying',s),30);s=end(s,'a');const ranged=command(s,{action:'attack',actorId:'b',targetId:'a',moveId:'water-gun'},{policy:'max'});assert.equal(ranged.result.events.attackBreakdown.accuracy.ac,12);const melee=command(s,{action:'attack',actorId:'b',targetId:'a',moveId:'tackle'},{policy:'max'});assert.equal(melee.result.events.attackBreakdown.accuracy.ac,10);
s=create({a:{moves:['aurora-veil']},rules:{weather:true},environment:env('hail')});s=attack(s,'aurora-veil');assert.equal(damageAfterDefense(s.combatants.find(c=>c.id==='a'),9,'fire'),4);assert.equal(summary(s).turn.resources.actionAvailable,true);assert.equal(summary(s).turn.resources.bonusActionAvailable,false);assert.throws(()=>attack(create({a:{moves:['aurora-veil']}}),'aurora-veil'),/requires hail/);
console.log('Stockpile, Spit Up, Swallow, Heal Order, Rest, weather, Geomancy, Kinesis and Aurora Veil: level scaling, resources and real-turn expiry PASS');
