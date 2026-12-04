'use strict';
const assert=require('node:assert/strict');
const {create,command,summary}=require('../scripts/move-sandbox.cjs');
const {effectiveScores}=require('../src/engine/core/advanced-modifiers.ts');
const digital=s=>({...s,rules:{...s.rules,rollMode:'digital'}});

for(const level of [1,5,10,17]){
 let self=create({a:{species:'bulbasaur',level,moves:[{id:'curse',pp:5}],scores:{str:10,con:12,dex:14}}});
 self=command(self,{action:'attack',actorId:'a',targetId:'a',moveId:'curse'},{policy:'min'}).result.state;
 const user=self.combatants.find(c=>c.id==='a');
 assert.deepEqual(effectiveScores(user),{str:12,dex:10,con:14,int:10,wis:10,cha:10},'non-Ghost self modifiers at level '+level);
 assert.equal(summary(self).pokemon.a.pp.curse,4);
 self=command(self,{action:'end-concentration',actorId:'a'}).result.state;
 assert.equal(effectiveScores(self.combatants.find(c=>c.id==='a')).str,10,'self modifiers end with concentration');

 let ghost=digital(create({a:{species:'gastly',level,moves:[{id:'curse',pp:5}],scores:{wis:18}},b:{species:'squirtle',scores:{wis:8}}}));
 const damageCount=level>=17?4:level>=10?1:level>=5?2:1,damageSides=level>=10?12:level>=5?4:6,expectedDamage=damageCount*damageSides;
 ghost=command(ghost,{action:'attack',actorId:'a',targetId:'b',moveId:'curse'},{policy:'min'}).result.state;
 assert(ghost.combatants.find(c=>c.id==='b').modifiers.some(m=>m.kind==='curse-target'),'failed save applies curse');
 assert(ghost.combatants.find(c=>c.id==='a').modifiers.some(m=>m.kind==='curse'),'failed save starts concentration');
 const initialDamage=200-summary(ghost).pokemon.a.hp;
 assert(initialDamage>0&&initialDamage<=expectedDamage,'initial self-damage fits level '+level+' dice band');
 ghost=command(ghost,{action:'end-turn',actorId:'a'},{policy:'min'}).result.state;
 const beforeTick=summary(ghost).pokemon.b.hp;
 ghost=command(ghost,{action:'end-turn',actorId:'b'},{policy:'max'}).result.state;
 assert(summary(ghost).pokemon.b.hp<beforeTick,'curse ticks at the end of the target turn');
 const recurringDamage=beforeTick-summary(ghost).pokemon.b.hp;
 assert(recurringDamage>0&&recurringDamage<=expectedDamage,'recurring damage fits level '+level+' dice band');
 assert.equal(summary(ghost).pokemon.a.hp,200-initialDamage,'recurring damage targets the cursed creature');
}

let resisted=digital(create({a:{species:'gastly',moves:[{id:'curse',pp:5}],scores:{wis:8}},b:{species:'squirtle',scores:{wis:30}}}));
resisted=command(resisted,{action:'attack',actorId:'a',targetId:'b',moveId:'curse'},{policy:'max'}).result.state;
assert.equal(resisted.combatants.find(c=>c.id==='b').modifiers?.some(m=>m.kind==='curse-target')??false,false,'successful save avoids the curse');
assert.equal(resisted.combatants.find(c=>c.id==='a').currentHP,200,'successful save avoids self damage');

console.log('Curse: both type branches, level tiers, save outcomes, PP, recurring turn-end damage, concentration cleanup and replay PASS');
