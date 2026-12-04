'use strict';
const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {phaseState,phaseTargetAllowed}=require('../src/engine/core/phase-state.ts');
const {battleMoveTargetEligible}=require('../src/engine/core/support-moves.ts');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const at=(x,y=0)=>({x,y,elevation:0});
const pp=(s,id,m)=>get(s,id).pokemon.learnedMoves.find(x=>x.moveId===m).pp.remaining;
const end=(s,id,policy='seeded')=>command(s,{action:'end-turn',actorId:id},{policy}).result.state;
const cast=(s,id,move,target,faces=[],policy='strict',extra={})=>command(s,{action:'attack',actorId:id,targetId:target,moveId:move,...extra},{faces,policy}).result;
const families=[['bounce',[2,2,4,6],[6,8,6,6]],['dig',[2,2,4,6],[6,8,6,6]],['dive',[2,2,4,6],[6,8,6,6]],['fly',[2,2,3,4],[8,10,10,12]],['phantom-force',[2,2,3,4],[8,10,10,12]],['shadow-force',[4,5,6,6],[6,6,8,12]]];
for(const [move,counts,sides] of families)for(const [i,level] of [1,5,10,17].entries()){
 const spec={a:{species:'machop',level,moves:[{id:move,pp:1},'tackle']},b:{species:'squirtle',maxHP:500,moves:['tackle','water-gun'],position:at(move==='phantom-force'?5:25)}};
 const s=create(spec),charge=cast(s,'a',move,'a').state;
 assert.equal(pp(charge,'a',move),0);
 assert.equal(phaseState(get(charge,'a')).amount,0);
 assert.equal(charge.turn.resources.actionAvailable,false);
 let next=end(charge,'a');
 assert(!battleMoveTargetEligible(get(next,'b'),get(next,'a'),'water-gun'));
 assert.throws(()=>cast(next,'b','water-gun','a'),/eligible target|Invalid move target/);
 next=end(next,'b');assert.equal(phaseState(get(next,'a')).amount,1);
 assert.throws(()=>cast(next,'a','tackle','b'),/eligible target|Finish the phased move|Invalid move target/);
 const faces=[17,12,...Array(counts[i]).fill(sides[i])];
 const chosenPoint=move==='shadow-force'?at(30):undefined;
 const result=cast(next,'a',move,'b',faces,'strict',chosenPoint?{areaPoint:chosenPoint}:{}),evidence=result.events.attackBreakdown;
 assert.equal(evidence.accuracy.condition,'advantage');
 assert(evidence.accuracy.hit);
 assert(!phaseState(get(result.state,'a')));
 assert.equal(pp(result.state,'a',move),0);
 assert.equal(result.state.turn.resources.actionAvailable,false);
 const p=get(result.state,'a').position,q=get(result.state,'b').position;assert(Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y))<=5);
 if(chosenPoint)assert.deepEqual(p,chosenPoint,'Shadow Force uses the selected legal point');
 const miss=cast(next,'a',move,'b',[1,1]).state;
 assert(!phaseState(get(miss,'a')));assert.equal(pp(miss,'a',move),0);
 const expired=end(next,'a');assert(!phaseState(get(expired,'a')));
 if(move==='bounce')assert.equal(get(result.state,'b').nonvolatile?.kind,'paralyzed');
}
{
 const s=create({a:{moves:[{id:'shadow-force',pp:1}]},b:{position:at(25)}});
 const ready=end(end(cast(s,'a','shadow-force','a').state,'a'),'b');
 assert.throws(()=>cast(ready,'a','shadow-force','b',[17,12,6,6,6,6],'strict',{areaPoint:at(40)}),/No legal reappearance/);
}
const dig=create({a:{moves:['dig']},b:{species:'diglett',position:at(5)}});
const ready=end(end(cast(dig,'a','dig','a').state,'a'),'b');
assert.equal(cast(ready,'a','dig','b',[19,6,6]).events.attackBreakdown.accuracy.condition,'normal');
for(const move of ['phantom-force','shadow-force']){
 const s=create({a:{moves:[move]},b:{moves:['protect','detect']}});
 const ready=end(end(cast(s,'a',move,'a').state,'a'),'b');
 const r=cast(ready,'a',move,'b',move==='phantom-force'?[19,18,8,8]:[19,18,6,6,6,6]);
 assert(!r.state.pendingMoveReaction);
}
for(const [level,count] of [[1,2],[5,4],[10,5],[17,6]]){
 const s=create({a:{moves:['swift'],level,species:'rattata',scores:{dex:30}},b:{maxHP:500,modifiers:[{kind:'phase-charge',moveId:'dig',amount:0,expiresRound:2,expiresOnTurn:true,expiresAtEnd:true}]},extra:[{id:'c',side:1,spec:{maxHP:500,position:at(5,5)}}],initiative:[20,2,1]});
 const targets=Array.from({length:count},(_,i)=>i%2?'c':'b');
 const r=cast(s,'a','swift','b',Array(count).fill(4),'strict',{targetIds:targets});
 assert.equal(pp(r.state,'a','swift'),9);
 assert.equal(r.events.targetResults.length,count);
 assert.equal(get(r.state,'b').currentHP,500-4*Math.ceil(count/2));
 assert.equal(get(r.state,'c').currentHP,500-4*Math.floor(count/2));
 const single=cast(s,'a','swift','b',Array(count).fill(3));assert.equal(get(single.state,'b').currentHP,500-3*count);
}
for(const phase of ['fly','bounce','dig','dive','phantom-force','shadow-force']){
 const s=create({a:{moves:['sky-uppercut']},b:{modifiers:[{kind:'phase-charge',moveId:phase,amount:0,expiresRound:2,expiresOnTurn:true,expiresAtEnd:true}]}});
 if(['fly','bounce'].includes(phase))assert(cast(s,'a','sky-uppercut','b',[19,6,6]).events.attackBreakdown.accuracy.hit);
 else assert.throws(()=>cast(s,'a','sky-uppercut','b'),/eligible target|Invalid move target/);
}
const hole=create({a:{moves:['hyperspace-hole'],species:'machop'},b:{moves:['protect','detect'],position:at(35)}});
const r=cast(hole,'a','hyperspace-hole','b',[6,6]);
assert(r.events.attackBreakdown.automaticHit);assert(!r.state.pendingMoveReaction);
assert.equal(pp(r.state,'a','hyperspace-hole'),2);
assert.equal(get(r.state,'a').position.x,30);
console.log('Nine phase-family moves: all four tiers, PP, legal reappearance, untargetability, exceptions, expiry, Tremorsense, protection, multi-target and replay PASS');
const phaseModifier=moveId=>({kind:'phase-charge',moveId,amount:0,expiresRound:2,expiresOnTurn:true,expiresAtEnd:true});
const areaBase=create({a:{moves:['earthquake'],species:'machop'},b:{species:'squirtle',maxHP:500}});
const groundNormal=cast(areaBase,'a','earthquake','a',[],'max').state;
const burrowed={...areaBase,combatants:areaBase.combatants.map(c=>c.id==='b'?{...c,modifiers:[phaseModifier('dig')]}:c)};
const groundDig=cast(burrowed,'a','earthquake','a',[],'max').state;
assert.equal(500-get(groundDig,'b').currentHP,2*(500-get(groundNormal,'b').currentHP),'Dig takes double Earthquake damage');
const ethereal={...areaBase,combatants:areaBase.combatants.map(c=>c.id==='b'?{...c,modifiers:[phaseModifier('fly')]}:c)};
assert.equal(get(cast(ethereal,'a','earthquake','a',[],'max').state,'b').currentHP,500);
const {decideEnemy}=require('../src/engine/core/combat-ai.ts');
const aicreate=create({a:{moves:[{id:'fly',pp:1}]},b:{position:at(25)}});
const aiready=end(end(cast(aicreate,'a','fly','a').state,'a'),'b');
const ai=decideEnemy(aiready,registry,'a',{}, {minX:-30,maxX:40,minY:-30,maxY:40},'hard');
assert.equal(ai.kind,'attack');assert.equal(ai.moveId,'fly');assert.equal(ai.targetId,'b');
const wall=Object.fromEntries([-5,0,5].flatMap(dx=>[-5,0,5].filter(dy=>dx||dy).map(dy=>[(25+dx)+','+dy,'blocked'])));
const blocked={...aiready,battlefieldTerrain:wall};
assert.throws(()=>cast(blocked,'a','fly','b'),/No legal reappearance/);
const swiftMiss=create({a:{moves:['swift']},b:{species:'gastly',modifiers:[phaseModifier('dig')]}});
assert.equal(get(cast(swiftMiss,'a','swift','b',[4,4]).state,'b').currentHP,200,'Swift still respects Ghost immunity');
console.log('Phase exceptions: Earthquake double damage, airborne exclusion, AI zero-PP release, blocked landing and immunity PASS');
