const assert=require('node:assert/strict');
const {create,command,summary,registry}=require('../scripts/move-sandbox.cjs');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const {typeMultiplier}=require('../src/engine/core/resolution.ts');
const {battleMoveTiming}=require('../src/engine/core/battle.ts');
const {statusRestrictions,statusDisadvantages}=require('../src/engine/core/status-rules.ts');
const attack=(s,id,faces,actorId='a',targetId='b')=>command(s,{action:'attack',actorId,targetId,moveId:id},{faces}).result.state;
const end=(s,id,faces=[])=>command(s,{action:'end-turn',actorId:id},{faces}).result.state;
const target=s=>s.combatants.find(c=>c.id==='b');
const scores={str:10,dex:10,con:10,int:10,wis:10,cha:10};
const trap=(s,id)=>target(s).modifiers?.find(m=>m.moveId===id&&m.sourceId==='a');
for(const id of ['bind','constrict','wrap','clamp','submission','vice-grip','whirlpool','anchor-shot','spirit-shackle','rock-tomb','sand-tomb'])for(const [i,level] of [1,5,10,17].entries()){
 const r=compiledDirectMoves[id], [count]=r.dice[i].split('d').map(Number),stats=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,r.type),mult=typeMultiplier(r.type,registry.getSpecies('squirtle'));
 let s=create({a:{level,moves:[{id,pp:5},'tackle']},b:{maxHP:1000}});
 const hp=summary(s).pokemon.b.hp;
 s=attack(s,id,[r.save?1:19,...Array(count).fill(2)]);
 const damage=Math.floor((count*2+stats.damageBonus)*mult);
 assert.equal(summary(s).pokemon.b.hp,hp-damage,id);
 assert.equal(trap(s,id).kind,r.trap);assert.equal(trap(s,id).dc,stats.saveDC);assert.equal(summary(s).pokemon.a.pp[id],4);
 assert.equal(summary(s).pokemon.b.speed,r.trap==='switch-lock'?30:0);
 assert.equal(statusRestrictions(target(s)).restrained,['anchor','restrain'].includes(r.trap));
 if(r.repeat){
  assert.throws(()=>attack(s,id,[]),/subsequent turn/);
  s=end(s,'a',[1]);assert.equal(trap(s,id).kind,r.trap);
  assert.equal(summary(s).pokemon.b.speed,0);
  s=end(s,'b');
  if(r.repeat!=='scaled')assert.equal(battleMoveTiming(s,s.combatants[0],id,'1 action','b'),'1 bonus action');
  const before=summary(s).pokemon.b.hp;
  const [n]=r.repeat==='scaled'?r.dice[i].split('d').map(Number):r.repeat.split('d').map(Number);
  const res=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:id},{faces:Array(n).fill(2)});
  s=res.result.state;
  const expected=Math.floor((n*2+(r.repeat==='scaled'?stats.damageBonus:0))*mult);
  assert.equal(before-summary(s).pokemon.b.hp,expected,id+' repeat');
  assert.equal(res.result.events.attackBreakdown.automaticHit,true);
  assert.equal(summary(s).turn.resources.actionAvailable,r.repeat!=='scaled');
  assert.equal(summary(s).turn.resources.bonusActionAvailable,r.repeat==='scaled');
  assert.equal(summary(s).pokemon.a.pp[id],3);
  assert.throws(()=>attack(s,id,[]),/subsequent turn/);
  s=end(s,'a',[20]);assert.equal(trap(s,id),undefined);assert.equal(summary(s).pokemon.b.speed,30);
 }else if(r.trap==='anchor'){
  s=end(s,'a',[20]);assert.equal(trap(s,id),undefined);assert.equal(summary(s).pokemon.b.speed,30);
 }else{
  s=end(s,'a');assert(trap(s,id));s=end(s,'b');assert(trap(s,id));
 }
 let miss=create({a:{level,moves:[id]},b:{maxHP:1000}});
 miss=attack(miss,id,r.save?[20,...Array(count).fill(2)]:[1]);assert.equal(trap(miss,id),undefined);
 if(r.save)assert.equal(summary(miss).pokemon.b.hp,1000-Math.floor(Math.floor((count*2+stats.damageBonus)/2)*mult));
}
console.log('11 grapple/restrain/lock moves x four level bands, repeated attacks, PP, escape and immunity of action resources PASS');

// Switching gates and linked cleanup on actual V2 commands.
function withReserve(s){
 const a=s.combatants.find(c=>c.id==='a');
 const reserve={...a,id:'reserve',pokemon:{...a.pokemon,id:'reserve'},deployment:'recalled',position:undefined,entry:undefined,modifiers:[],volatile:[]};
 return {...s,combatants:[...s.combatants,reserve]};
}
for(const id of ['anchor-shot','spirit-shackle']){
 let s=withReserve(create({b:{moves:[id]},initiative:[1,20]}));
 s=attack(s,id,[19,2,2],'b','a');s=end(s,'b',id==='anchor-shot'?[1]:[]);
 assert.throws(()=>command(s,{action:'switch',actorId:'a',incomingId:'reserve'}),/cannot switch/);
}
let s=withReserve(create({a:{moves:['spirit-shackle']}}));s=attack(s,'spirit-shackle',[19,2,2]);s=end(end(s,'a'),'b');
s=command(s,{action:'switch',actorId:'a',incomingId:'reserve'},{policy:'seeded'}).result.state;
assert.equal(trap(s,'spirit-shackle'),undefined);
s=create({a:{moves:['bind']}});s=attack(s,'bind',[19,2]);s=end(s,'a',[1]);
assert.throws(()=>command(s,{action:'move',actorId:'b',path:[{x:10,y:0,elevation:0}]}),/Insufficient movement|Opportunity attacks possible/);
s=end(s,'b');s=command(s,{action:'move',actorId:'a',path:[{x:0,y:5,elevation:0},{x:0,y:10,elevation:0}],decline:true}).result.state;assert.equal(trap(s,'bind'),undefined);
console.log('Actual V2 switch blocking, source recall and grapple movement cleanup PASS');
