const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const p=(s,id)=>s.combatants.find(c=>c.id===id);
const ready=(id,a={},b={},extra={})=>create({a:{species:'rattata',moves:[id],...a},b:{species:'rattata',...b},...extra});
const use=(s,moveId,faces,targetId='b')=>command(s,{action:'attack',actorId:'a',targetId,moveId},{faces});
const end=(s,id)=>command(s,{action:'end-turn',actorId:id}).result.state;
for(const [i,level] of [1,5,10,17].entries()){
 const s=ready('present',{level,scores:{dex:14}},{hp:40,ac:1});
 for(const face of [1,2]){
  const r=use(s,'present',[face,6]);
  assert.equal(p(r.result.state,'b').currentHP,48);
  assert.equal(p(r.result.state,'a').pokemon.learnedMoves[0].pp.remaining,9);
  assert.equal(r.rolls.length,2);
 }
 const n=[1,2,1,4][i],r=use(s,'present',[18,...Array(n).fill(2)]);
 assert(p(r.result.state,'b').currentHP<40);
 const t=ready('thrash',{level});
 const count=[1,2,2,4][i],dice=Array(count).fill(2);
 const combo=use(t,'thrash',[18,...dice,3,...dice,4,...dice]);
 assert.equal(combo.rolls.length,1+count*3+2);
 assert(p(combo.result.state,'a').volatile.some(m=>m.kind==='confused'));
 assert.equal(combo.result.events.attackBreakdown.multiHit.strikes.length,3);
 const stopped=use(t,'thrash',[18,...dice,2]);
 assert.equal(stopped.result.events.attackBreakdown.multiHit.strikes.length,1);
 assert(p(use(t,'thrash',[1]).result.state,'a').volatile.some(m=>m.kind==='confused'));
 for(const [save,expected] of [[1,51],[20,25]]){
  const r=use(ready('final-gambit',{level,hp:51,tempHP:9},{species:'squirtle'}),'final-gambit',[save]);
  assert.equal(p(r.result.state,'a').currentHP,0);assert.equal(p(r.result.state,'a').temporaryHP,0);
  assert.equal(p(r.result.state,'b').currentHP,200-expected);assert.equal(r.rolls.length,1);assert.equal(r.result.state.status,'completed');
 }
}
const immune=use(ready('final-gambit',{hp:40},{species:'gastly'}),'final-gambit',[1]);assert.equal(p(immune.result.state,'b').currentHP,200);assert.equal(p(immune.result.state,'a').currentHP,0);
const protectedState=end(ready('final-gambit',{hp:40},{moves:['protect']},{initiative:[1,20]}),'b');
const pending=use(protectedState,'final-gambit',[]).result.state;
const protectedResult=command(pending,{action:'move-reaction',actorId:'b',moveId:'protect'}).result.state;
assert.equal(p(protectedResult,'a').currentHP,0);assert.equal(p(protectedResult,'b').currentHP,200);
const shielded=end(ready('psychic-fangs',{}, {moves:['light-screen']},{initiative:[1,20]}),'b');
const offer=use(shielded,'psychic-fangs',[18,4,4]).result.state;
const yes=command(offer,{action:'move-reaction',actorId:'b',moveId:'light-screen'}).result.state;
const no=command(offer,{action:'move-reaction',actorId:'b'}).result.state;
assert.equal(p(yes,'b').currentHP,p(no,'b').currentHP);assert.equal(p(yes,'b').pokemon.learnedMoves[0].pp.remaining,2);
const harden=use(ready('psychic-fangs',{}, {modifiers:[{kind:'harden',amount:5,expiresRound:10}]}),'psychic-fangs',[18,4,4]);
assert.equal(p(harden.result.state,'b').currentHP,197);
console.log('Present, Thrash, Final Gambit, Psychic Fangs: scaling, healing, combo cap, sacrifice, type immunity and screen reaction PASS');

const {effectiveAC}=require('../src/engine/core/defensive-effects.ts');
const {concentrating}=require('../src/engine/core/concentration.ts');
const {battleMoveTargets}=require('../src/engine/core/support-moves.ts');
const flower=ready('flower-shield',{species:'bulbasaur',moves:['flower-shield','barrier']},{species:'bulbasaur'},{extra:[{id:'c',side:0,spec:{species:'oddish',position:{x:0,y:15,elevation:0}}},{id:'d',side:0,spec:{species:'rattata',position:{x:0,y:5,elevation:0}}},{id:'e',side:0,spec:{species:'oddish',position:{x:0,y:20,elevation:0}}}],initiative:[20,1,2,3,4]});
const bloom=use(flower,'flower-shield',[],'a').result.state;
assert(concentrating(p(bloom,'a'),'flower-shield'));
assert.deepEqual(['a','b','c','d','e'].map(id=>effectiveAC(p(bloom,id),bloom)),[12,10,12,10,10]);
const moved={...bloom,combatants:bloom.combatants.map(c=>c.id==='c'?{...c,position:{x:0,y:20,elevation:0}}:c.id==='e'?{...c,position:{x:0,y:15,elevation:0}}:c)};
assert.equal(effectiveAC(p(moved,'c'),moved),10);assert.equal(effectiveAC(p(moved,'e'),moved),12);
const canceled=command(bloom,{action:'end-concentration',actorId:'a'}).result.state;
assert.equal(effectiveAC(p(canceled,'a'),canceled),10);assert.equal(effectiveAC(p(canceled,'c'),canceled),10);
assert(!p(canceled,'a').modifiers.some(m=>m.kind==='flower-shield-eligible'));
const lure=ready('follow-me',{moves:['follow-me']},{moves:['tackle','snarl']},{extra:[{id:'c',side:0,spec:{position:{x:5,y:5,elevation:0}}}],initiative:[20,19,1]});
const lured=end(use(lure,'follow-me',[],'a').result.state,'a');
assert.deepEqual(battleMoveTargets(lured,p(lured,'b'),'tackle').map(x=>x.id),['a']);
assert.throws(()=>command(lured,{action:'attack',actorId:'b',targetId:'c',moveId:'tackle'},{faces:[18,4]}),/Follow Me/);
const hitLure=command(lured,{action:'attack',actorId:'b',targetId:'a',moveId:'tackle'},{faces:[18,4]}).result.state;
assert.equal(p(hitLure,'a').currentHP,196);
assert.equal(battleMoveTargets(lured,p(lured,'b'),'snarl').some(x=>x.id==='c'),true);
const distant={...lured,combatants:lured.combatants.map(c=>c.id==='b'?{...c,position:{x:55,y:0,elevation:0}}:c)};
assert(battleMoveTargets(distant,p(distant,'b'),'tackle').some(x=>x.id==='c'));
const afterLure=end(end(hitLure,'b'),'c');assert(!p(afterLure,'a').modifiers.some(m=>m.kind==='follow-me'));
console.log('Flower Shield and Follow Me: type and range, dynamic aura, concentration cancellation, authoritative targeting, expiry PASS');
