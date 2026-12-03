const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const {compiledAreaMoves}=require('../src/engine/core/compiled-area-moves.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const actor=(s,id)=>s.combatants.find(p=>p.id===id);
const use=(moveId,targetId='b')=>({action:'attack',actorId:'a',targetId,moveId});
const targetAt=x=>({x,y:0,elevation:0});
const checkResources=(r,id,pp)=>{assert.equal(actor(r.state,'a').pokemon.learnedMoves.find(m=>m.moveId===id).pp.remaining,pp);assert.equal(r.state.turn.resources.actionAvailable,false)};
assert.deepEqual(compiledDirectMoves['night-shade'].dice,['1d6','2d4','1d12','4d4']);
assert.equal(compiledDirectMoves['seismic-toss'].criticalThreshold,19);
assert.equal(compiledAreaMoves['sonic-boom'].fixed,20);
for(const [level,targetLevel,count,sides] of [[1,3,1,6],[5,7,2,4],[10,13,1,12],[17,20,4,4]]){
 const s=create({a:{level,species:'machop',scores:{str:18},moves:['seismic-toss']},b:{level:targetLevel,species:'squirtle'}});
 for(const [face,factor] of [[18,1],[19,2],[20,2]]){
  const r=command(s,use('seismic-toss'),{faces:[face]});
  const ev=r.result.events.attackBreakdown;
  assert.equal(ev.accuracy.critical,factor===2);
  assert.equal(ev.damage.subtotal,targetLevel);
  assert.equal(ev.damage.preTypeMultiplier??1,factor);
  assert.equal(ev.damage.final,targetLevel*factor);
  assert.deepEqual(ev.damage.rolls,[]);
  assert.deepEqual(r.rolls.map(x=>x.value),[face]);
  assert.equal(actor(r.result.state,'b').currentHP,200-targetLevel*factor);
  checkResources(r.result,'seismic-toss',9);
 }
 const miss=command(s,use('seismic-toss'),{faces:[1]}).result;
 assert.equal(miss.events.attackBreakdown.accuracy.hit,false);assert.equal(actor(miss.state,'b').currentHP,200);
 const n=create({a:{level,species:'rattata',scores:{wis:18,int:18},moves:['night-shade']},b:{species:'squirtle',level:targetLevel}});
 for(const [face,crit] of [[19,1],[20,2]]){
  const rolls=Array(count*crit).fill(sides);
  const r=command(n,use('night-shade'),{faces:[face,...rolls]});
  const ev=r.result.events.attackBreakdown;
  assert.equal(ev.damage.subtotal,count*sides*crit+level);
  assert.equal(ev.damage.rolls[0].modifier,level);
  assert.equal(ev.damage.final,count*sides*crit+level);
  assert.equal(actor(r.result.state,'b').currentHP,200-ev.damage.final);
  checkResources(r.result,'night-shade',9);
 }
 const nMiss=command(n,use('night-shade'),{faces:[1]}).result;
 assert.equal(nMiss.events.attackBreakdown.accuracy.hit,false);assert.equal(actor(nMiss.state,'b').currentHP,200);
 const ghost=create({a:{level,species:'gastly',moves:['night-shade']},b:{species:'abra'}});
 const a=actor(ghost,'a');
 const stats=getMoveStats(level,a.abilityScores,registry.getMove('night-shade').movePower,registry.getSpecies('gastly').types,'ghost');
 const g=command(ghost,use('night-shade'),{faces:[19,...Array(count).fill(sides)]}).result;
 assert.equal(g.events.attackBreakdown.damage.subtotal,count*sides+level+stats.stab);
 assert.equal(g.events.attackBreakdown.damage.final,2*(count*sides+level+stats.stab));
 const boom=create({a:{level,species:'rattata',scores:{str:18,dex:18},moves:['sonic-boom']},
 b:{species:'squirtle',position:targetAt(20)},extra:[
 {id:'c',side:0,spec:{species:'squirtle',position:targetAt(-20)}},
 {id:'d',side:1,spec:{species:'gastly',position:{x:0,y:5,elevation:0}}},
 {id:'e',side:1,spec:{species:'squirtle',position:targetAt(25)}}
 ],initiative:[20,1,2,3,4]});
 const boomResult=command(boom,use('sonic-boom','a'),{faces:[1,20,1]});
 assert.deepEqual(boomResult.rolls.map(r=>r.value),[1,20,1]);
 assert.equal(actor(boomResult.result.state,'b').currentHP,180);
 assert.equal(actor(boomResult.result.state,'c').currentHP,190);
 assert.equal(actor(boomResult.result.state,'d').currentHP,200);
 assert.equal(actor(boomResult.result.state,'e').currentHP,200);
 assert.equal(actor(boomResult.result.state,'a').currentHP,200);
 checkResources(boomResult.result,'sonic-boom',9);
}
for(const [id,species,rolls] of [['seismic-toss','gastly',[19]],['night-shade','rattata',[19,6]]]){
 const s=create({a:{species:'rattata',moves:[id]},b:{species,level:10}});
 const r=command(s,use(id),{faces:rolls}).result;
 assert.equal(r.events.attackBreakdown.damage.final,0);
}
const reflect=command(create({a:{moves:['seismic-toss']},b:{species:'squirtle',level:10,moves:['reflect']},initiative:[1,20]}),{action:'end-turn',actorId:'b'}).result.state;
const pending=command(reflect,use('seismic-toss'),{faces:[19]}).result.state;
assert.equal(pending.pendingMoveReaction.offer.incomingDamage,20);
const screened=command(pending,{action:'move-reaction',actorId:'b',moveId:'reflect'}).result;
assert.equal(screened.events.attackBreakdown.damage.final,10);
console.log('Sonic Boom, Seismic Toss and Night Shade: four tiers, exact formulas, critical damage, type effectiveness, area boundaries, PP and replay PASS');
