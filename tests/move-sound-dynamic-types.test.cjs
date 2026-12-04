'use strict';
const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {moveRestriction}=require('../src/engine/core/concentration.ts');
const {soundMoveIds}=require('../src/engine/core/sound-moves.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const {effectiveTypeMultiplier}=require('../src/engine/core/effective-types.ts');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const end=(s,id)=>command(s,{action:'end-turn',actorId:id},{policy:'seeded'}).result.state;
const attack=(s,move,faces,choice)=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId:move,...(choice?{damageTypeChoice:choice}:{})},{faces}).result;
const pp=(s,id,move)=>get(s,id).pokemon.learnedMoves.find(m=>m.moveId===move).pp.remaining;
for(const [level,count,sides] of [[1,2,6],[5,2,8],[10,4,6],[17,6,6]]){
 const s=create({a:{level,species:'machop',moves:['throat-chop']},b:{moves:['hyper-voice','tackle','noble-roar','chatter'],maxHP:500}});
 const duration=level===17?4:level===10?3:level===5?2:1;
 const hit=attack(s,'throat-chop',[19,...Array(count).fill(sides),duration]);
 assert.equal(hit.events.attackBreakdown.damage.final,count*sides);
 assert.equal(pp(hit.state,'a','throat-chop'),9);
 assert.match(moveRestriction(hit.state,get(hit.state,'b'),'noble-roar'),/Throat Chop/);
 assert(!moveRestriction(hit.state,get(hit.state,'b'),'tackle'));
 assert.equal(get(hit.state,'b').modifiers.find(m=>m.kind==='throat-chop').expiresRound,duration);
 let t=end(hit.state,'a');
 for(let n=0;n<duration;n++){
  for(const moveId of ['hyper-voice','chatter'])assert.throws(()=>command(t,{action:'attack',actorId:'b',targetId:'a',moveId},{faces:[15]}),/Throat Chop/);
  t=end(end(t,'b'),'a');
 }
 assert(!moveRestriction(t,get(t,'b'),'hyper-voice'));
 assert(!moveRestriction(t,get(t,'b'),'chatter'));
 assert.equal(get(t,'b').modifiers?.some(m=>m.kind==='throat-chop'),false);
 assert(!get(attack(s,'throat-chop',[1]).state,'b').modifiers?.some(m=>m.kind==='throat-chop'));
}
assert(soundMoveIds.every(id=>registry.getMove(id)), 'Sound list is catalog-backed');
for(const [level,count,sides] of [[1,2,8],[5,2,10],[10,3,10],[17,4,12]]){
 for(const [species,move,type,choice] of [
  ['exeggcute','multi-attack','grass','grass'],
  ['exeggcute','multi-attack','psychic','psychic'],
  ['oricorio-baile-style','revelation-dance','fire'],
  ['oricorio-pom-pom-style','revelation-dance','electric'],
  ['oricorio-pau-style','revelation-dance','psychic'],
  ['oricorio-sensu-style','revelation-dance','ghost'],
  ['squirtle','revelation-dance','normal']
 ]){
  const s=create({a:{species,level,moves:[move],scores:{str:18,dex:18,cha:18}},b:{species:'squirtle',maxHP:500}});
  const result=attack(s,move,[19,...Array(count).fill(sides)],choice);
  const evidence=result.events.attackBreakdown;
  const stats=getMoveStats(level,get(s,'a').abilityScores,registry.getMove(move).movePower,registry.getSpecies(species).types,type);
  const mult=effectiveTypeMultiplier(type,get(s,'b'),registry.getSpecies('squirtle'),registry);
  assert.equal(evidence.damageType,type);
  assert.equal(evidence.damage.rolls[0].modifier,stats.damageBonus);
  assert.equal(evidence.damage.final,Math.floor((count*sides+stats.damageBonus)*mult));
  assert.equal(pp(result.state,'a',move),registry.getMove(move).pp.maximum-1);
 }
}
const dual=create({a:{species:'exeggcute',moves:['multi-attack']}});
assert.equal(attack(dual,'multi-attack',[19,8,8]).events.attackBreakdown.damageType,'grass');
assert.throws(()=>attack(dual,'multi-attack',[],'fire'),/current type/);
const shifted=create({a:{species:'exeggcute',moves:['multi-attack'],modifiers:[{kind:'type-shift',types:['water'],expiresRound:10,expiresOnTurn:true}]}});
assert.equal(attack(shifted,'multi-attack',[19,8,8],'water').events.attackBreakdown.damageType,'water');
assert.throws(()=>attack(shifted,'multi-attack',[],'grass'),/current type/);
const defensive=create({a:{species:'exeggcute',moves:['multi-attack'],modifiers:[{kind:'defensive-type-shift',types:['water'],expiresRound:10,expiresOnTurn:true}]}});
assert.throws(()=>attack(defensive,'multi-attack',[],'water'),/current type/);
const {decideEnemy}=require('../src/engine/core/combat-ai.ts');
const ai=decideEnemy(dual,registry,'a',{}, {minX:-30,maxX:40,minY:-30,maxY:40},'normal');
assert.equal(ai.kind,'attack');assert.equal(ai.moveId,'multi-attack');assert.equal(ai.damageTypeChoice,'grass');
const silent=create({a:{moves:['tackle']},b:{moves:['noble-roar'],modifiers:[{kind:'throat-chop',expiresRound:2,expiresOnTurn:true,expiresAtEnd:true}]},initiative:[1,20]});
const ready=end(silent,'b');const suppressed=attack(ready,'tackle',[19,6]);
assert.equal(suppressed.state.pendingMoveReaction,undefined);assert.equal(pp(suppressed.state,'b','noble-roar'),3);
console.log('Throat Chop, Multi-Attack and Revelation Dance: all level bands, four styles, current-type choices, effective type shifts, silence duration and replay PASS');
