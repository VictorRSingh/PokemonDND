'use strict';
const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const pp=(s,id,m)=>get(s,id).pokemon.learnedMoves.find(x=>x.moveId===m)?.pp.remaining;
const turn=s=>s.initiative[s.turn.slotIndex].id;
const cast=(s,actorId,moveId,targetId,faces=[],extra={})=>command(s,{action:'attack',actorId,moveId,targetId,...extra},{faces,policy:'hit'}).result.state;
const end=(s,actorId)=>command(s,{action:'end-turn',actorId},{policy:'seeded'}).result.state;
const reaction=(s,actorId,moveId,faces=[])=>command(s,{action:'move-reaction',actorId,moveId},{faces,policy:'hit'}).result.state;
const has=(s,id,kind)=>get(s,id).modifiers?.some(m=>m.kind===kind);
const nextRound=s=>end(end(s,'a'),'b');
let pass=0,fail=0;
function check(name,fn){try{fn();pass++;console.log('PASS',name);}catch(e){fail++;console.error('FAIL',name,e.stack);}}
check('Fling consumes priced item on hit AND miss; rejects unknown price',()=>{
 const s=create({a:{species:'machop',moves:['fling','recycle'],heldItemId:'potion'},b:{species:'machop'}});
 for(const face of [19,1]){const r=cast(s,'a','fling','b',[face]);assert.equal(get(r,'a').pokemon.heldItemId,undefined);assert.equal(get(r,'a').consumedHeldItem.itemId,'potion');assert.equal(pp(r,'a','fling'),pp(s,'a','fling')-1);assert.equal(get(r,'b').currentHP<200,face===19);}
 const restored=cast(nextRound(cast(s,'a','fling','b',[19])),'a','recycle','a');assert.equal(get(restored,'a').pokemon.heldItemId,'potion');assert.equal(get(restored,'a').consumedHeldItem.recycled,true);
 const bad=create({a:{moves:['fling'],heldItemId:'unknown-price'}});
 assert.throws(()=>cast(bad,'a','fling','b'),/verified handbook price/);
});
for(const move of ['bug-bite','pluck'])check(move+' consumes target berry and heals attacker, then Recycle reapplies once',()=>{
 const s=create({a:{species:'machop',moves:[move,'recycle'],hp:100},b:{species:'machop',heldItemId:'oran-berry'}});
 const r=cast(s,'a',move,'b');assert.equal(get(r,'b').pokemon.heldItemId,undefined);assert.ok(get(r,'a').currentHP>100);assert.equal(get(r,'a').consumedHeldItem.itemId,'oran');
 assert.throws(()=>cast(r,'a','recycle','a'),/eligible previously consumed/);
 const n=nextRound(r),z=cast(n,'a','recycle','a');assert.ok(get(z,'a').currentHP>get(n,'a').currentHP);assert.equal(get(z,'a').consumedHeldItem.recycled,true);assert.equal(pp(z,'a','recycle'),pp(s,'a','recycle')-1);
 const again=nextRound(z);assert.throws(()=>cast(again,'a','recycle','a'),/eligible previously consumed/);
});
check('After You immediately interrupts and restores original action budget',()=>{
 let s=create({a:{moves:['after-you','tackle']},extra:[{id:'c',side:0,spec:{position:{x:0,y:5,elevation:0}}}],initiative:[20,10,1]});
 s=cast(s,'a','after-you','c');assert.equal(turn(s),'c');assert.equal(s.afterYouResume.actorId,'a');s=end(s,'c');assert.equal(turn(s),'a');assert.equal(s.turn.resources.actionAvailable,true);assert.equal(s.turn.resources.bonusActionAvailable,false);assert.equal(s.afterYouResume,undefined);s=end(s,'a');assert.equal(turn(s),'b');s=end(s,'b');assert.equal(s.round,2);assert.equal(turn(s),'a');
});
check('After You nests and resumes each interrupted turn in order',()=>{
 let s=create({a:{moves:['after-you']},b:{moves:['after-you']},extra:[{id:'c',side:0,spec:{moves:['after-you'],position:{x:0,y:5,elevation:0}}}],initiative:[20,10,1]});
 s=cast(s,'a','after-you','c');assert.equal(turn(s),'c');
 s=cast(s,'c','after-you','b');assert.equal(turn(s),'b');assert.equal(s.afterYouResume.parent.actorId,'a');
 s=end(s,'b');assert.equal(turn(s),'c');assert.equal(s.afterYouResume.actorId,'a');
 s=end(s,'c');assert.equal(turn(s),'a');assert.equal(s.afterYouResume,undefined);
});
check('Sky Drop initial grapple, automatic release, PP only once',()=>{
 const s=create({a:{species:'machop',moves:['sky-drop']},b:{species:'machop'}});
 const a=cast(s,'a','sky-drop','b',[19]);assert.equal(get(a,'b').currentHP,200);assert.ok(has(a,'b','grapple'));assert.ok(has(a,'a','move-charge'));
 const b=nextRound(a),r=cast(b,'a','sky-drop','b',[5,5]);assert.ok(get(r,'b').currentHP<200);assert.ok(!has(r,'b','grapple'));assert.ok(!has(r,'a','move-charge'));assert.equal(pp(r,'a','sky-drop'),pp(s,'a','sky-drop')-1);
});
check('Sky Drop escape uses an action and ends the linked charge only on success',()=>{
 const s=create({a:{species:'machop',moves:['sky-drop'],scores:{str:18}},b:{species:'machop'}});
 const grappled=end(cast(s,'a','sky-drop','b',[19]),'a');
 for(const [face,success] of [[1,false],[20,true]]){
  const r=command(grappled,{action:'escape-web',actorId:'b'},{faces:[face]}).result;
  assert.equal(r.state.turn.resources.actionAvailable,false);
  assert.match(r.message,/Sky Drop escape/);
  assert.equal(!!has(r.state,'a','move-charge'),!success);
  assert.equal(!!has(r.state,'b','grapple'),!success);
 }
 const flying=create({a:{species:'machop',moves:['sky-drop']},b:{species:'pidgey'}});
 const ready=nextRound(cast(flying,'a','sky-drop','b',[19]));
 const released=command(ready,{action:'attack',actorId:'a',targetId:'b',moveId:'sky-drop'},{faces:[]}).result.state;
 assert.equal(get(released,'b').currentHP,get(flying,'b').currentHP);
 assert(!has(released,'b','grapple'));
});
check('Future Sight immediate damage and delayed charge/release',()=>{
 const s=create({a:{moves:['future-sight']},b:{}}),r=cast(s,'a','future-sight','b',[19,5,5]);assert.ok(get(r,'b').currentHP<200);
 const a=cast(s,'a','future-sight','b',[],{buffChoice:'delay'});assert.equal(get(a,'b').currentHP,200);assert.ok(has(a,'a','move-charge'));const n=nextRound(a),z=cast(n,'a','future-sight','b',[19,5,5]);assert.ok(get(z,'b').currentHP<200);assert.equal(z.turn.resources.actionAvailable,true);assert.equal(pp(z,'a','future-sight'),pp(s,'a','future-sight')-1);
 let offTurn=end(a,'a');const opponentTurn=offTurn.turn.resources;const offTurnRelease=cast(offTurn,'a','future-sight','b',[19,5,5]);assert.ok(get(offTurnRelease,'b').currentHP<200);assert.deepEqual(offTurnRelease.turn.resources,opponentTurn);assert.equal(pp(offTurnRelease,'a','future-sight'),pp(s,'a','future-sight')-1);
});
check('Swords Dance +1 AC while charged, releases with bonus action and one PP',()=>{
 let s=create({a:{moves:['swords-dance']}}),r=cast(s,'a','swords-dance','a');assert.equal(get(r,'a').modifiers.find(m=>m.kind==='move-charge').damageBonus,1);r=nextRound(r);r=cast(r,'a','swords-dance','b',[19,3,3]);assert.ok(get(r,'b').currentHP<200);assert.ok(!has(r,'a','move-charge'));assert.equal(r.turn.resources.actionAvailable,true);assert.equal(r.turn.resources.bonusActionAvailable,false);assert.equal(pp(r,'a','swords-dance'),pp(s,'a','swords-dance')-1);
});
check('Outrage automatic three rounds then confusion',()=>{
 const s=create({a:{species:'machop',moves:['outrage']},b:{species:'machop'}});
 const first=cast(s,'a','outrage','b',[4]);assert.ok(has(first,'a','outrage'));assert.ok(get(first,'b').currentHP<200);const second=nextRound(first);assert.ok(get(second,'b').currentHP<get(first,'b').currentHP);assert.equal(second.turn.resources.actionAvailable,false);const third=nextRound(second);assert.ok(get(third,'b').currentHP<get(second,'b').currentHP);assert.ok(!has(third,'a','outrage'));assert.ok(get(third,'a').volatile.some(m=>m.kind==='confused'));assert.equal(pp(third,'a','outrage'),pp(s,'a','outrage')-1);
});
check('Outrage follow-up respects full cover',()=>{
 const s=create({a:{species:'gyarados',moves:['outrage']},b:{position:{x:10,y:0,elevation:0}}});
 const first=cast(s,'a','outrage','b',[4]);
 const blocked={...first,battlefieldTerrain:{'5,0':'wall'}};
 const second=nextRound(blocked);
 assert.equal(get(second,'b').currentHP,get(first,'b').currentHP);
 assert.ok(!has(second,'a','outrage'));
 assert.ok(get(second,'a').volatile.some(m=>m.kind==='confused'));
});
check('Assist asks ally for consent; consumes actor action and ally PP only on acceptance',()=>{
 const s=create({a:{moves:['assist']},extra:[{id:'c',side:0,spec:{moves:['tackle'],position:{x:0,y:5,elevation:0}}}],initiative:[20,10,1]});
 const p=cast(s,'a','assist','c');assert.deepEqual(p.pendingMoveReaction.offer.moveIds,['tackle']);
 const r=reaction(p,'c','tackle');assert.ok(get(r,'b').currentHP<200);assert.equal(pp(r,'c','tackle'),pp(s,'c','tackle')-1);assert.equal(r.turn.resources.actionAvailable,true,'Assist grants the ally action without spending the user action');assert.equal(r.turn.resources.bonusActionAvailable,false);
 const decline=reaction(p,'c',undefined);assert.equal(decline.turn.resources.actionAvailable,true);assert.equal(get(decline,'b').currentHP,200);
});
check('Sketch copies TM once and replaces its slot',()=>{
 let s=create({a:{moves:['sketch']},b:{moves:['shadow-ball']}});s=end(s,'a');const p=cast(s,'b','shadow-ball','a');assert.ok(p.pendingMoveReaction.offer.moveIds.includes('sketch'));const r=reaction(p,'a','sketch');assert.equal(get(r,'a').sketchedMoveId,'shadow-ball');assert.equal(pp(r,'a','shadow-ball'),registry.getMove('shadow-ball').pp.maximum);assert.equal(pp(r,'a','sketch'),undefined);assert.equal(r.reactionAvailable.a,false);
});
check('Transform copies moves and species, preserves HP, restores at concentration end',()=>{
 let s=create({a:{moves:['transform'],hp:150},b:{species:'machop',moves:['tackle'],scores:{str:16}}});
 s={...s,combatants:s.combatants.map(p=>p.id==='a'?{...p,trainerControlLevel:20}:p)};
 const r=cast(s,'a','transform','b');assert.equal(get(r,'a').pokemon.speciesId,'machop');assert.equal(get(r,'a').abilityScores.str,16);assert.equal(get(r,'a').currentHP,150);assert.ok(pp(r,'a','tackle')>0);
 const z=command(r,{action:'end-concentration',actorId:'a'},{policy:'seeded'}).result.state;assert.equal(get(z,'a').pokemon.speciesId,get(s,'a').pokemon.speciesId);assert.equal(get(z,'a').currentHP,150);assert.equal(pp(z,'a','transform'),pp(s,'a','transform')-1);assert.equal(get(z,'a').transformOriginal,undefined);
});
console.log(pass+'/'+(pass+fail)+' focused stateful checks passed');process.exitCode=fail?1:0;
