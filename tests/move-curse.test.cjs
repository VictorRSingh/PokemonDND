'use strict';
const assert=require('node:assert/strict');
const {create,command,summary}=require('../scripts/move-sandbox.cjs');
const {effectiveScores}=require('../src/engine/core/advanced-modifiers.ts');

for(const [level,count,sides] of [[1,1,6],[5,2,4],[10,1,12],[17,4,4]]){
 let self=create({a:{species:'bulbasaur',level,moves:[{id:'curse',pp:5}],scores:{str:10,con:12,dex:14}}});
 assert.throws(()=>command(self,{action:'attack',actorId:'a',targetId:'b',moveId:'curse'}),/No eligible target/);
 self=command(self,{action:'attack',actorId:'a',targetId:'a',moveId:'curse'},{policy:'min'}).result.state;
 const user=self.combatants.find(c=>c.id==='a');
 assert.deepEqual(effectiveScores(user),{str:12,dex:10,con:14,int:10,wis:10,cha:10},'non-Ghost self modifiers at level '+level);
 assert.equal(summary(self).pokemon.a.pp.curse,4);
 self=command(self,{action:'end-concentration',actorId:'a'}).result.state;
 assert.equal(effectiveScores(self.combatants.find(c=>c.id==='a')).str,10,'self modifiers end with concentration');

 let ghost=create({a:{species:'gastly',level,moves:[{id:'curse',pp:5}],scores:{wis:18}},b:{species:'squirtle',scores:{wis:8}}});
 ghost=command(ghost,{action:'attack',actorId:'a',targetId:'b',moveId:'curse'},{faces:[1,...Array(count).fill(sides)]}).result.state;
 assert(ghost.combatants.find(c=>c.id==='b').modifiers.some(m=>m.kind==='curse-target'),'failed save applies curse');
 assert(ghost.combatants.find(c=>c.id==='a').modifiers.some(m=>m.kind==='curse'),'failed save starts concentration');
 const initialDamage=200-summary(ghost).pokemon.a.hp;
 assert.equal(initialDamage,count*sides,'initial self-damage at level '+level);
 assert.equal(summary(ghost).turn.resources.actionAvailable,false);
 ghost=command(ghost,{action:'end-turn',actorId:'a'},{policy:'min'}).result.state;
 const beforeTick=summary(ghost).pokemon.b.hp;
 ghost=command(ghost,{action:'end-turn',actorId:'b'},{faces:Array(count).fill(sides)}).result.state;
 const recurringDamage=beforeTick-summary(ghost).pokemon.b.hp;
 assert.equal(recurringDamage,count*sides,'recurring damage at level '+level);
 assert.equal(summary(ghost).pokemon.a.hp,200-initialDamage,'recurring damage targets the cursed creature');
}

let resisted=create({a:{species:'gastly',moves:[{id:'curse',pp:5}],scores:{wis:8}},b:{species:'squirtle',scores:{wis:30}}});
resisted=command(resisted,{action:'attack',actorId:'a',targetId:'b',moveId:'curse'},{policy:'max'}).result.state;
assert.equal(resisted.combatants.find(c=>c.id==='b').modifiers?.some(m=>m.kind==='curse-target')??false,false,'successful save avoids the curse');
assert.equal(resisted.combatants.find(c=>c.id==='a').currentHP,200,'successful save avoids self damage');

const attack={action:'attack',actorId:'a',targetId:'b',moveId:'curse'};
const fainted=command(create({a:{species:'gastly',hp:1,moves:['curse']}}),attack,{faces:[1,6]}).result.state;
assert.equal(summary(fainted).pokemon.a.hp,0);
assert.equal(summary(fainted).pokemon.b.modifiers.some(m=>m.kind==='curse-target'),false);

let immune=create({a:{species:'gastly',moves:['curse']},b:{species:'eevee'}});
immune=command(immune,attack,{faces:[1,6]}).result.state;
immune=command(immune,{action:'end-turn',actorId:'a'}).result.state;
immune=command(immune,{action:'end-turn',actorId:'b'},{faces:[6]}).result.state;
assert.equal(summary(immune).pokemon.b.hp,200,'Ghost immunity applies to recurring damage');

let stacked=create({
 a:{species:'gastly',moves:['curse']}, b:{species:'squirtle'},
 extra:[{id:'c',side:0,spec:{species:'gastly',moves:['curse'],position:{x:5,y:5,elevation:0}}}],
 initiative:[20,1,15],
});
stacked=command(stacked,attack,{faces:[1,6]}).result.state;
stacked=command(stacked,{action:'end-turn',actorId:'a'}).result.state;
stacked=command(stacked,{...attack,actorId:'c'},{faces:[1,6]}).result.state;
stacked=command(stacked,{action:'end-turn',actorId:'c'}).result.state;
stacked=command(stacked,{action:'end-turn',actorId:'b'},{faces:[5,6]}).result.state;
assert.equal(summary(stacked).pokemon.b.hp,189,'separate live sources each tick');
stacked=command(stacked,{action:'end-concentration',actorId:'a'}).result.state;
assert.deepEqual(summary(stacked).pokemon.b.modifiers.filter(m=>m.kind==='curse-target').map(m=>m.sourceId),['c']);

console.log('Curse: both type branches, level tiers, save outcomes, PP, recurring turn-end damage, concentration cleanup and replay PASS');
