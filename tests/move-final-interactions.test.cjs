'use strict';
const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const pp=(s,id,m)=>get(s,id).pokemon.learnedMoves.find(x=>x.moveId===m)?.pp.remaining;
const cast=(s,actorId,moveId,targetId,faces=[],extra={})=>{let next=command(s,{action:'attack',actorId,moveId,targetId,...extra},{faces,policy:'hit'}).result.state;for(const request of next.pendingMoveSwitches??[])next=command(next,{action:'resolve-move-switch',outgoingId:request.targetId,incomingId:'c'},{policy:'seeded'}).result.state;return next;};
const end=(s,actorId)=>command(s,{action:'end-turn',actorId},{policy:'seeded'}).result.state;
const reaction=(s,actorId,moveId,faces=[])=>command(s,{action:'move-reaction',actorId,moveId},{faces,policy:'hit'}).result.state;
const has=(s,id,kind)=>get(s,id).modifiers?.some(m=>m.kind===kind);
const reserve={id:'c',side:0,reserve:true,spec:{species:'machop'}};
let pass=0,fail=0;
function check(name,fn){try{fn();pass++;console.log('PASS',name);}catch(e){fail++;console.error('FAIL',name,e.stack);}}
for(const m of ['u-turn','volt-switch','parting-shot'])check(m+' switches to eligible reserve',()=>{
 const s=create({a:{species:'machop',moves:[m]},b:{species:'machop'},extra:[reserve]});
 const r=cast(s,'a',m,'b',[m==='parting-shot'?1:19]);assert.equal(get(r,'a').deployment,'recalled');assert.equal(get(r,'c').deployment,'active');assert.equal(pp(r,'a',m),pp(s,'a',m)-1);
 if(m==='parting-shot')assert.ok(has(r,'b','parting-shot'));
});
for(const m of ['circle-throw','dragon-tail'])check(m+' forces opponent replacement',()=>{
 const s=create({a:{species:'machop'},b:{species:'machop',moves:[m]},extra:[reserve],initiative:[1,20]});
 const r=cast(s,'b',m,'a',[m==='dragon-tail'?1:19]);assert.equal(get(r,'a').deployment,'recalled');assert.equal(get(r,'c').deployment,'active');
});
check('Baton Pass transfers substitute and conditions',()=>{
 const s=create({a:{moves:['baton-pass','substitute']},extra:[reserve]});
 const armed=cast(s,'a','substitute','a');const amount=get(armed,'a').modifiers.find(m=>m.kind==='substitute').amount;
 const r=cast(armed,'a','baton-pass','a');assert.equal(get(r,'c').deployment,'active');assert.equal(get(r,'c').modifiers.find(m=>m.kind==='substitute').amount,amount);assert.ok(!has(r,'a','substitute'));
 const poisoned=create({a:{moves:['baton-pass'],nonvolatile:{kind:'poisoned',sourceId:'b',appliedRound:1}},extra:[reserve]});
 const z=cast(poisoned,'a','baton-pass','a');assert.equal(get(z,'c').nonvolatile.kind,'poisoned');assert.equal(get(z,'a').nonvolatile,undefined);
});
check('Whirlwind failed save knocks prone and adds AC',()=>{
 const s=create({a:{moves:['whirlwind']},b:{species:'machop'}});const r=cast(s,'a','whirlwind','a',[1]);assert.ok(has(r,'b','prone'));assert.ok(has(r,'a','whirlwind'));
});
check('Simple Beam failed WIS save changes ability; successful save preserves it',()=>{
 const s=create({a:{moves:['simple-beam']},b:{species:'squirtle',ability:'torrent'}});
 const r=cast(s,'a','simple-beam','b',[1]);assert.equal(get(r,'b').modifiers.find(m=>m.kind==='ability-shift').abilityId,'simple');const z=cast(s,'a','simple-beam','b',[20]);assert.ok(!has(z,'b','ability-shift'));
});
check('Round ally reaction adds damage die and consumes ally PP',()=>{
 let s=create({a:{moves:['round']},b:{species:'machop'},extra:[{id:'c',side:0,spec:{moves:['round'],position:{x:0,y:5,elevation:0}}}],initiative:[10,1,20]});s=end(s,'c');let p=cast(s,'a','round','b',[1]);assert.ok(p.pendingMoveReaction.offer.moveIds.includes('round'));
 const r=reaction(p,'c','round',[5,5]);assert.equal(pp(r,'c','round'),pp(s,'c','round')-1);assert.equal(get(r,'b').currentHP,190);
});
check('Spacial Rend failed save margin makes target ethereal',()=>{
 const s=create({a:{moves:['spacial-rend'],scores:{wis:20,str:20,cha:20,dex:20,con:20}},b:{species:'machop'}});const r=cast(s,'a','spacial-rend','a',[1]);assert.ok(get(r,'b').currentHP<200);assert.ok(has(r,'b','ethereal'));
 const {areaMoves}=require('../src/engine/core/area-moves.ts');
 assert.deepEqual(areaMoves['spacial-rend'],{radius:50,type:'dragon',ability:'con',dice:['5d6','4d10','6d10','8d12'],half:true});
 assert.ok(!has(end(end(r,'a'),'b'),'b','ethereal'),'Ethereal ends when the caster starts its next turn');
 const saved=cast(s,'a','spacial-rend','a',[20]);
 assert.ok(!has(saved,'b','ethereal'));
 assert.ok(get(saved,'b').currentHP>get(r,'b').currentHP);
});
for(const m of ['dragon-ascent','dragon-hammer'])check(m+' damages primary and splash targets',()=>{
 const s=create({a:{species:'machop',moves:[m]},b:{species:'machop'},extra:[{id:'c',side:1,spec:{species:'machop',position:{x:10,y:0,elevation:0}}}],initiative:[20,10,1]});
 const r=cast(s,'a',m,'b',m==='dragon-hammer'?[19,4,4,1]:[19,3,3,3,3,3,20]);assert.ok(get(r,'b').currentHP<200);assert.ok(get(r,'c').currentHP<200);if(m==='dragon-ascent')assert.ok(has(r,'a','hyperspace-fury'));
});
check('Metronome d100 index 24 delegates Thunderbolt',()=>{
 const s=create({a:{moves:['metronome']},b:{species:'machop'}}),r=cast(s,'a','metronome','b',[24]);assert.ok(get(r,'b').currentHP<200);assert.equal(pp(r,'a','metronome'),pp(s,'a','metronome')-1);assert.equal(get(r,'a').pokemon.learnedMoves.length,1);
});
check('Captivate opposite gender reaction negates hit',()=>{
 let s=create({a:{moves:['captivate']},b:{moves:['tackle']}});s={...s,combatants:s.combatants.map(p=>({...p,pokemon:{...p.pokemon,gender:p.id==='a'?'female':'male'}}))};s=end(s,'a');let p=cast(s,'b','tackle','a',[19]);assert.ok(p.pendingMoveReaction.offer.moveIds.includes('captivate'));const r=reaction(p,'a','captivate',[1]);assert.equal(get(r,'a').currentHP,200);assert.equal(pp(r,'a','captivate'),pp(s,'a','captivate')-1);
});
check('Captivate requires known male/female opposite-gender pairing',()=>{
 for(const [reactorGender,attackerGender] of [[undefined,'male'],['genderless','male'],['male','male'],['female','female']]){
  let s=create({a:{moves:['captivate']},b:{moves:['tackle']}});
  s={...s,combatants:s.combatants.map(p=>({...p,pokemon:{...p.pokemon,...(p.id==='a'?{gender:reactorGender}:{gender:attackerGender})}}))};
  s=end(s,'a');const p=cast(s,'b','tackle','a',[19]);assert.ok(!p.pendingMoveReaction?.offer.moveIds.includes('captivate'),`${reactorGender}/${attackerGender} must not offer Captivate`);
 }
});
check('Shell Trap arm, detonate without second PP, damage every creature in its radius',()=>{
 let s=create({a:{moves:['shell-trap']},b:{species:'machop',moves:['tackle']}});const armed=cast(s,'a','shell-trap','a');assert.ok(has(armed,'a','shell-trap'));s=end(armed,'a');const p=cast(s,'b','tackle','a',[19]);assert.ok(p.pendingMoveReaction.offer.moveIds.includes('shell-trap'));const r=reaction(p,'a','shell-trap');assert.ok(get(r,'b').currentHP<200);assert.ok(r.concentrationEvents.some(message=>/Exeggcute took \d+ Fire damage/.test(message)),'the trap owner is inside its own 5-foot radius');assert.ok(!has(r,'a','shell-trap'));assert.equal(pp(r,'a','shell-trap'),pp(armed,'a','shell-trap'));
});
check('Me First preemptive copy uses own reaction and PP',()=>{
 let s=create({a:{species:'machop',moves:['me-first']},b:{species:'machop',moves:['tackle']}});s=end(s,'a');const p=cast(s,'b','tackle','a');assert.ok(p.pendingMoveReaction.offer.moveIds.includes('me-first'));const r=reaction(p,'a','me-first',[19,19,5,5]);assert.equal(get(r,'b').currentHP,179,'Me First doubles the four level-tier damage dice');assert.equal(pp(r,'a','me-first'),pp(s,'a','me-first')-1);assert.equal(pp(r,'a','tackle'),undefined);
});
check('Me First excludes Fake Out',()=>{
 let s=create({a:{species:'machop',moves:['me-first']},b:{species:'machop',moves:['fake-out']}});s=end(s,'a');const r=cast(s,'b','fake-out','a');assert.ok(!r.pendingMoveReaction?.offer.moveIds.includes('me-first'));
});
check('Me First dispatches a selected multi-projectile attack at its source',()=>{
 let s=create({a:{species:'machop',moves:['me-first']},b:{species:'machop',moves:['swift']}});s=end(s,'a');
 const pending=command(s,{action:'attack',actorId:'b',targetId:'a',moveId:'swift',targetIds:['a','a']},{faces:[],policy:'hit'}).result.state;
 assert.ok(pending.pendingMoveReaction.offer.moveIds.includes('me-first'));
 const r=reaction(pending,'a','me-first',[1,1,1,1]);
 assert.ok(get(r,'b').currentHP<200,'The copied Swift projectiles hit the incoming attacker');
 assert.equal(pp(r,'a','me-first'),pp(s,'a','me-first')-1);
 assert.equal(pp(r,'b','swift'),pp(s,'b','swift')-1,'the original Swift spends PP once after Me First');
});
check('Snatch transfers a positive status cure and prevents its source move',()=>{
 let s=create({a:{moves:['snatch']},b:{moves:['heal-bell']}});
 s={...s,combatants:s.combatants.map(p=>({...p,nonvolatile:{kind:'burned',sourceId:p.id==='a'?'b':'a',appliedRound:1}}))};
 s=end(s,'a');const p=cast(s,'b','heal-bell','b');assert.ok(p.pendingMoveReaction.offer.moveIds.includes('snatch'));
 const r=reaction(p,'a','snatch',[1]);assert.equal(get(r,'a').nonvolatile,undefined,'snatcher gains the cure');
 assert.equal(get(r,'b').nonvolatile.kind,'burned','source move fails and its cure is undone');
});
check('Retaliate prompts surviving ally and damages creature responsible for faint',()=>{
 let s=create({a:{moves:['retaliate'],position:{x:0,y:5,elevation:0}},b:{species:'machop',moves:['tackle']},extra:[{id:'c',side:0,spec:{species:'machop',hp:1,position:{x:0,y:0,elevation:0}}}],initiative:[20,10,1]});s=end(s,'a');const p=cast(s,'b','tackle','c',[19,6]);assert.ok(p.pendingMoveReaction.offer.moveIds.includes('retaliate'));const r=reaction(p,'a','retaliate');assert.ok(get(r,'b').currentHP<200);assert.equal(get(r,'c').currentHP,0);assert.equal(pp(r,'a','retaliate'),pp(s,'a','retaliate')-1);
});
check('Snatch transfers a positive stat increase and prevents its source move',()=>{
 let s=create({a:{moves:['snatch']},b:{moves:['shell-smash']}});s=end(s,'a');
 const p=cast(s,'b','shell-smash','b');assert.ok(p.pendingMoveReaction.offer.moveIds.includes('snatch'));
 const r=reaction(p,'a','snatch',[1]);assert.equal(get(r,'b').modifiers?.some(m=>m.kind==='shell-smash'),false);
 assert.ok(get(r,'a').modifiers?.some(m=>m.kind==='stat-transfer'&&(m.statDelta.attack??0)>0&&(m.statDelta.damage??0)>0),'snatcher receives the source stat increases');
 assert.equal(get(r,'b').modifiers?.some(m=>m.kind==='stat-transfer'&&(m.statDelta.ac??0)<0),false,'source move and its penalty are undone');
});
check('Snatch steals positive self healing after failed save',()=>{
 let s=create({a:{moves:['snatch'],hp:100},b:{moves:['recover'],hp:100}});s=end(s,'a');let p=cast(s,'b','recover','b');assert.ok(p.pendingMoveReaction.offer.moveIds.includes('snatch'));let r=reaction(p,'a','snatch',[1]);assert.equal(get(r,'b').currentHP,100);assert.ok(get(r,'a').currentHP>100);assert.equal(pp(r,'a','snatch'),pp(s,'a','snatch')-1);
});
check('Roar of Time grants constrained extra action on large save failure',()=>{
 let s=create({a:{moves:['roar-of-time','tackle'],scores:{str:20,wis:20}},b:{species:'machop'}});let r=cast(s,'a','roar-of-time','a',[1]);assert.ok(get(r,'a').roarOfTime?.targetIds.includes('b'));assert.ok(has(r,'a','attack-recharge'));const n=cast(r,'a','tackle','b');assert.ok(get(n,'b').currentHP<get(r,'b').currentHP);assert.equal(get(n,'a').roarOfTime,undefined);
});
console.log(pass+'/'+(pass+fail)+' focused interaction checks passed');process.exitCode=fail?1:0;
