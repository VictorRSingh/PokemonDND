const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const end=(s,id,options={})=>command(s,{action:'end-turn',actorId:id},options).result.state;
const cycle=(s,options={})=>end(end(s,'a'),'b',options);

// Bide stores actual damage received during its charge, then deals twice that
// accumulated amount as typeless damage on a successful ranged attack.
let s=create({a:{species:'machop',scores:{str:18},moves:['bide']},b:{species:'squirtle',scores:{str:18},moves:['tackle']}});
const pp=get(s,'a').pokemon.learnedMoves[0].pp.remaining;
s=command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'bide'}).result.state;
assert.equal(get(s,'a').pokemon.learnedMoves[0].pp.remaining,pp-1);
assert.equal(get(s,'a').modifiers.find(m=>m.moveId==='bide').damageBonus??0,0);
s=end(s,'a');
const hpBefore=get(s,'a').currentHP;
s=command(s,{action:'attack',actorId:'b',targetId:'a',moveId:'tackle'},{policy:'hit'}).result.state;
const taken=hpBefore-get(s,'a').currentHP;
assert(taken>0);
assert.equal(get(s,'a').modifiers.find(m=>m.moveId==='bide').damageBonus,taken);
s=end(s,'b');
assert.equal(get(s,'a').modifiers.find(m=>m.moveId==='bide').amount,1,'Bide becomes release-ready on the next own turn');
const enemyBefore=get(s,'b').currentHP;
const released=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'bide'},{policy:'hit'}).result;
assert.equal(get(released.state,'b').currentHP,enemyBefore-taken*2);
assert.equal(get(released.state,'a').pokemon.learnedMoves[0].pp.remaining,pp-1);
assert(!get(released.state,'a').modifiers.some(m=>m.moveId==='bide'));

// Level 10 Bide can be held through a second own turn and adds damage taken
// during that optional stockpile turn.
s=create({a:{species:'machop',level:10,scores:{str:18},moves:['bide']},b:{species:'squirtle',scores:{str:18},moves:['tackle']}});
s=command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'bide'}).result.state;
s=end(s,'a');let hp=get(s,'a').currentHP;
s=command(s,{action:'attack',actorId:'b',targetId:'a',moveId:'tackle'},{policy:'hit'}).result.state;
const first=hp-get(s,'a').currentHP;
s=end(s,'b');assert.equal(get(s,'a').modifiers.find(m=>m.kind==='bide').amount,1);
s=end(s,'a');hp=get(s,'a').currentHP;
s=command(s,{action:'attack',actorId:'b',targetId:'a',moveId:'tackle'},{policy:'hit'}).result.state;
const second=hp-get(s,'a').currentHP;
assert.equal(get(s,'a').modifiers.find(m=>m.kind==='bide').damageBonus,first+second);
s=end(s,'b');
const heldRelease=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'bide'},{policy:'hit'}).result;
assert.equal(200-get(heldRelease.state,'b').currentHP,(first+second)*2);

// Holding again uses the release turn. A different action cancels that option.
for(const level of [1,10]){
 const initial=create({a:{species:'machop',level,moves:['bide','tackle'],modifiers:[{kind:'aqua-ring',expiresRound:10,expiresOnTurn:true}]}});
 const bide=command(initial,{action:'attack',actorId:'a',targetId:'a',moveId:'bide'},{faces:[]}).result.state;
 assert(get(bide,'a').modifiers.some(m=>m.kind==='aqua-ring'),'Bide preserves existing concentration');
 const ready=cycle(bide);
 const spent=command(ready,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{policy:'hit'}).result.state;
 assert(!get(end(spent,'a'),'a').modifiers.some(m=>m.kind==='bide'));
 const waited=end(ready,'a');
 assert.equal(get(waited,'a').modifiers.find(m=>m.kind==='bide')?.amount,level===10?0:undefined);
 if(level===10){
  const stored=get(waited,'a').modifiers.find(m=>m.kind==='bide').damageBonus??0;
  let hit=command(waited,{action:'attack',actorId:'b',targetId:'a',moveId:'tackle'},{policy:'hit'}).result.state;
  assert(get(hit,'a').modifiers.find(m=>m.kind==='bide').damageBonus>stored,'Bide records damage during its one extra held turn');
  hit=end(hit,'b');assert(!get(end(hit,'a'),'a').modifiers.some(m=>m.kind==='bide'),'Bide cannot be held a third turn');
 }
}

// Misses do not schedule Doom Desire and a Bide release still consumes its
// stored charge without dealing damage.
s=create({a:{species:'machop',scores:{str:1},moves:['doom-desire']},b:{species:'squirtle',ac:30}});
s=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'doom-desire'},{policy:'miss'}).result.state;
assert(!get(s,'a').modifiers?.some(m=>m.moveId==='doom-desire'));

s=create({a:{species:'machop',scores:{str:18},moves:['bide']},b:{species:'squirtle',scores:{str:18},moves:['tackle']}});
s=command(s,{action:'attack',actorId:'a',targetId:'a',moveId:'bide'}).result.state;
s=end(s,'a');s=command(s,{action:'attack',actorId:'b',targetId:'a',moveId:'tackle'},{policy:'hit'}).result.state;s=end(s,'b');
const missHP=get(s,'b').currentHP,miss=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'bide'},{policy:'miss'}).result;
assert.equal(get(miss.state,'b').currentHP,missHP);
assert(!get(miss.state,'a').modifiers?.some(m=>m.moveId==='bide'));

// Doom Desire rolls its attack at activation, schedules only on a hit, then
// deals typeless level-scaled damage at the beginning of round three.
for(const [level,count] of [[1,2],[5,3],[10,7],[17,8]]){
 s=create({a:{species:'machop',level,scores:{str:18},moves:['doom-desire']},b:{species:'squirtle'}});
 const targetHP=get(s,'b').currentHP,pp=get(s,'a').pokemon.learnedMoves[0].pp.remaining;
 s=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'doom-desire'},{policy:'hit'}).result.state;
 assert.equal(get(s,'b').currentHP,targetHP,'Doom Desire has no activation damage');
 assert.equal(get(s,'a').pokemon.learnedMoves[0].pp.remaining,pp-1);
 assert(get(s,'a').modifiers.some(m=>m.moveId==='doom-desire'&&m.targetId==='b'&&m.appliedRound===3));
 s=cycle(s);assert.equal(get(s,'b').currentHP,targetHP,'the attack waits through round two');
 s=cycle(s,{faces:Array(count).fill(1)});
 assert.equal(get(s,'b').currentHP,targetHP-(count+4),'delayed typeless dice plus the saved MOVE modifier resolve at round three');
 assert(!get(s,'a').modifiers.some(m=>m.moveId==='doom-desire'));
}
console.log('Charge effects: Bide damage accumulation/release and Doom Desire delayed hit/round timing PASS');
