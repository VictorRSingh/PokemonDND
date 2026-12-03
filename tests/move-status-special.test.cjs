const assert=require('node:assert/strict');
const {create,command,summary}=require('../scripts/move-sandbox.cjs');
const {captureConditions}=require('../src/engine/core/capture-status.ts');
const act=(s,moveId,faces,actorId='a',targetId='b')=>command(s,{action:'attack',actorId,targetId,moveId},{faces});
const end=(s,actorId,faces=[])=>command(s,{action:'end-turn',actorId},{faces}).result.state;
for(const level of [1,5,10,17]){
 let s=create({a:{level,moves:[{id:'glare',pp:3}]}});
 s=act(s,'glare',[20]).result.state;assert.equal(summary(s).pokemon.b.nonvolatile,null);assert(s.combatants.find(c=>c.id==='b').modifiers.some(m=>m.kind==='glare-immunity'));
 s=end(end(s,'a'),'b');const again=act(s,'glare',[]);assert.equal(summary(again.result.state).pokemon.b.nonvolatile,null);assert.equal(summary(again.result.state).pokemon.a.pp.glare,1);
 s=create({a:{level,moves:[{id:'glare',pp:3}]}});s=act(s,'glare',[1]).result.state;assert.equal(summary(s).pokemon.b.nonvolatile,'paralyzed');
 s=create({a:{level,moves:[{id:'swagger',pp:3}]}});s=act(s,'swagger',[1]).result.state;
 assert.equal(s.combatants.find(c=>c.id==='b').volatile.find(m=>m.kind==='confused').attackBonus,2);
 s=end(s,'a');const reply=act(s,'tackle',[12,19,2],'b','a');assert.equal(reply.result.events.attackBreakdown.accuracy.modifier,4);
 assert.equal(captureConditions(reply.result.state.combatants.find(c=>c.id==='b'),reply.result.state.combatants).volatile[0].attackBonus,2);
 s=create({a:{level,moves:[{id:'swagger',pp:3}]}});s=act(s,'swagger',[20]).result.state;assert.equal(summary(s).pokemon.b.volatile.length,0);
 s=create({a:{level,moves:[{id:'venom-drench',pp:3}]}});s=act(s,'venom-drench',[1]).result.state;assert.equal(summary(s).pokemon.b.nonvolatile,'poisoned');
 s=end(end(s,'a'),'b');assert.equal(summary(s).pokemon.b.hp,198);
 s=act(s,'venom-drench',[]).result.state;assert.equal(s.combatants.find(c=>c.id==='b').nonvolatile.poisonDamageMultiplier,2);
 assert.equal(captureConditions(s.combatants.find(c=>c.id==='b'),s.combatants).nonvolatile.poisonDamageMultiplier,2);
 s=end(end(s,'a'),'b');assert.equal(summary(s).pokemon.b.hp,194);
 s=act(s,'venom-drench',[]).result.state;s=end(end(s,'a'),'b');assert.equal(summary(s).pokemon.b.hp,190);
}
console.log('Glare encounter immunity, Swagger confusion bonus and Venom Drench recurring poison: four level bands, real turn sequences and replay PASS');
