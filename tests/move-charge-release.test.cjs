const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const actor=(s,id)=>s.combatants.find(c=>c.id===id);
const use=(id,target='a')=>({action:'attack',actorId:'a',targetId:target,moveId:id});
const end=(s,id,options={})=>command(s,{action:'end-turn',actorId:id},options).result.state;
const ready=(s)=>end(end(s,'a'),'b');
for(const [id,level,count,sides,pp] of [
 ['focus-punch',1,3,8,10],['focus-punch',5,5,6,10],['focus-punch',10,4,12,10],['focus-punch',17,8,8,10],
 ['freeze-shock',1,3,8,3],['freeze-shock',5,5,6,3],['freeze-shock',10,4,12,3],['freeze-shock',17,8,8,3],
 ['sky-attack',1,3,8,3],['sky-attack',5,5,6,3],['sky-attack',10,4,12,3],['sky-attack',17,8,8,3],
 ['skull-bash',1,5,4,3],['skull-bash',5,3,10,3],['skull-bash',10,5,8,3],['skull-bash',17,8,8,3],
 ['beak-blast',1,3,8,10],['beak-blast',5,5,6,10],['beak-blast',10,4,12,10],['beak-blast',17,8,8,10],
]){
 const s=create({a:{species:'machop',level,scores:{str:18,dex:18},moves:[id]},b:{species:'squirtle',scores:{str:18},moves:['tackle']}});
 const activation=command(s,use(id),{faces:[]}).result;
 assert.equal(actor(activation.state,'a').pokemon.learnedMoves[0].pp.remaining,pp-1);
 assert.equal(actor(activation.state,'a').modifiers.find(m=>m.kind==='move-charge').amount,0);
 assert.throws(()=>command(activation.state,use(id,'b'),{faces:[19,...Array(count).fill(sides)]}),/No eligible target/);
 let charging=activation.state,next;
 if(id==='beak-blast'){
  charging=end(charging,'a');
  const hit=command(charging,{action:'attack',actorId:'b',targetId:'a',moveId:'tackle'},{policy:'hit'}).result;
  assert.equal(actor(hit.state,'b').nonvolatile?.kind,'burned','melee hits during the charge burn the attacker');
  assert(actor(hit.state,'a').modifiers.some(m=>m.kind==='move-charge'&&m.moveId==='beak-blast'),'retaliation does not consume the charge');
  next=end(hit.state,'b');
 }
 next??=ready(charging);
 assert.equal(actor(next,'a').modifiers.find(m=>m.kind==='move-charge').amount,1);
 const faces=[id==='freeze-shock'?15:18,...Array(count).fill(sides),...id==='skull-bash'?[1]:[]];
 const release=command(next,use(id,'b'),{faces}).result;
 assert.equal(actor(release.state,'a').pokemon.learnedMoves[0].pp.remaining,pp-1,'release must not debit PP twice');
 assert.equal(actor(release.state,'b').currentHP,200-release.events.attackBreakdown.damage.final);
 assert(!actor(release.state,'a').modifiers.some(m=>m.kind==='move-charge'));
 assert.equal(release.events.attackBreakdown.accuracy.critical,false);
 if(id==='freeze-shock')assert.equal(actor(release.state,'b').nonvolatile?.kind,'paralyzed');
 if(id==='skull-bash')assert(actor(release.state,'b').modifiers.some(m=>m.kind==='prone'),'Skull Bash knocks down on failed STR save');
}
for(const id of ['ice-burn','razor-wind']){
 const s=create({a:{species:'machop',moves:[id]},b:{species:'squirtle'}});
 const pp=actor(s,'a').pokemon.learnedMoves[0].pp.remaining;
 const start=command(s,use(id),{faces:[]}).result.state;
 if(id==='razor-wind')assert.equal(require('../src/engine/core/defensive-effects.ts').effectiveAC(actor(start,'a'),start),12);
 const next=ready(start),release=command(next,use(id),{policy:'min'}).result;
 assert.equal(actor(release.state,'a').pokemon.learnedMoves[0].pp.remaining,pp-1);
 assert(!actor(release.state,'a').modifiers.some(m=>m.kind==='move-charge'));
 assert(actor(release.state,'a').currentHP<200,'the self-centered burst includes its user');
 assert(actor(release.state,'b').currentHP<200);
}
for(const [level,count,sides] of [[1,3,8],[5,5,6],[10,4,12],[17,8,8]]){
 const s=create({a:{species:'machop',level,hp:100,scores:{wis:18},moves:['wish']},b:{species:'squirtle'}});
 const pp=actor(s,'a').pokemon.learnedMoves[0].pp.remaining;
 const cast=command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'wish'},{faces:[]}).result.state;
 assert.equal(actor(cast,'a').currentHP,100,'Wish does not heal on activation');
 assert.equal(actor(cast,'a').pokemon.learnedMoves[0].pp.remaining,pp-1);
 const beforeNext=ready(cast);assert.equal(actor(beforeNext,'a').currentHP,100,'Wish waits through the intervening turn');
 const healed=end(beforeNext,'a',{faces:Array(count).fill(1)});
 assert(actor(healed,'a').currentHP>100,'Wish heals at the end of the next own turn '+JSON.stringify({round:healed.turn.round,actor:actor(healed,'a')}));
 assert(!actor(healed,'a').modifiers?.some(m=>m.kind==='wish'),'Wish expires after resolving');
 assert.equal(actor(healed,'a').pokemon.learnedMoves[0].pp.remaining,pp-1,'delayed healing does not spend PP again');
}
const solarBlade=(options,target='a')=>create({rules:options?.sun?{weather:true}:{},...(options?.sun?{environment:{weather:'sun',terrain:'none',weatherUntil:10,terrainUntil:0}}:{}),a:{species:'machop',scores:{str:18,dex:18},moves:['solar-blade']},b:{species:'squirtle'}});
const bladeFaces=[18,1,1],normalBlade=solarBlade(),bladeCharge=command(normalBlade,use('solar-blade'),{faces:[]}).result.state;
const bladeRelease=command(ready(bladeCharge),use('solar-blade','b'),{faces:bladeFaces}).result;
const sunBlade=command(solarBlade({sun:true}),use('solar-blade','b'),{faces:bladeFaces}).result;
assert.equal(actor(sunBlade.state,'a').pokemon.learnedMoves[0].pp.remaining,4);
assert(!actor(sunBlade.state,'a').modifiers?.some(m=>m.kind==='move-charge'));
assert.equal(actor(sunBlade.state,'b').currentHP,200-20);
assert.equal(actor(bladeRelease.state,'b').currentHP,200-12);
const solarBeam=(sun)=>create({rules:{weather:true},environment:{weather:sun?'sun':'clear',terrain:'none',weatherUntil:10,terrainUntil:0},a:{species:'exeggcute',scores:{str:18,dex:18},moves:['solar-beam']},b:{species:'squirtle',position:{x:5,y:0,elevation:0}}});
const beamStart=command(solarBeam(false),use('solar-beam'),{faces:[]}).result.state;
const beamReady=ready(beamStart),line={x:40,y:0,elevation:0};
const beamRelease=command(beamReady,{...use('solar-beam'),areaPoint:line},{policy:'min'}).result;
assert.equal(actor(beamRelease.state,'a').pokemon.learnedMoves[0].pp.remaining,4);
assert(!actor(beamRelease.state,'a').modifiers.some(m=>m.kind==='move-charge'));
assert(actor(beamRelease.state,'b').currentHP<200);
const sunnyBeam=command(solarBeam(true),{...use('solar-beam','b'),areaPoint:line},{policy:'min'}).result;
assert.equal(actor(sunnyBeam.state,'a').pokemon.learnedMoves[0].pp.remaining,4);
assert(!actor(sunnyBeam.state,'a').modifiers?.some(m=>m.kind==='move-charge'));
assert(actor(sunnyBeam.state,'b').currentHP<actor(beamRelease.state,'b').currentHP,'harsh sunlight doubles MOVE damage');
const cancellable=create({a:{species:'machop',moves:['focus-punch']},b:{species:'squirtle'}});
const focused=command(cancellable,use('focus-punch'),{faces:[]}).result.state;
const cancelled=command(focused,{action:'end-concentration',actorId:'a'}).result.state;
assert(!actor(cancelled,'a').modifiers.some(m=>m.kind==='move-charge'));
const interruptedBase=create({a:{species:'machop',scores:{con:1},moves:['focus-punch']},b:{species:'squirtle',scores:{str:18},moves:['tackle']}});
const interruptedCharge=command(interruptedBase,use('focus-punch'),{faces:[]}).result.state;
const afterA=end(interruptedCharge,'a');
const interruption=command(afterA,{action:'attack',actorId:'b',targetId:'a',moveId:'tackle'},{policy:'hit'}).result.state;
assert(!actor(interruption,'a').modifiers?.some(m=>m.kind==='move-charge'),'failed concentration save cancels the stored charge');
const missedRelease=end(ready(command(interruptedBase,use('focus-punch'),{faces:[]}).result.state),'a');
assert(!actor(missedRelease,'a').modifiers?.some(m=>m.kind==='move-charge'),'unused charge expires after its release turn');
console.log('Charge release: ten moves; four-level direct and area release, Beak Blast melee retaliation, Wish delayed healing, sunlight instant Solar moves, PP once, readiness, early-release rejection, save status, temporary AC, cancellation and cleanup PASS');
