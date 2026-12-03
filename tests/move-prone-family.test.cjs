const assert=require('node:assert/strict');
const {create,command,summary,registry}=require('../scripts/move-sandbox.cjs');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const {typeMultiplier}=require('../src/engine/core/resolution.ts');
const {statusRestrictions}=require('../src/engine/core/status-rules.ts');
const {decideEnemy}=require('../src/engine/core/combat-ai.ts');
const scores={str:10,dex:10,con:10,int:10,wis:10,cha:10};
const act=(s,id,faces,actorId='a',targetId='b')=>command(s,{action:'attack',actorId,targetId,moveId:id},{faces});
const end=(s,id)=>command(s,{action:'end-turn',actorId:id}).result.state;
const prone=(s,id)=>!!s.combatants.find(c=>c.id===id).modifiers?.some(m=>m.kind==='prone');
for(const id of ['body-slam','low-sweep','headbutt','icy-wind','grass-knot','rock-slide'])for(const [i,level] of [1,5,10,17].entries()){
 const r=compiledDirectMoves[id], [count]=r.dice[i].split('d').map(Number),stats=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,r.type);
 const mult=typeMultiplier(r.type,registry.getSpecies('squirtle'));
 for(const fail of [false,true]){
  const s=create({a:{level,moves:[{id,pp:3}]}});
  const dice=Array(count).fill(2),faces=r.save?.mode==='damage'?[fail?1:20,...dice]:r.save?[19,...dice,fail?1:20]:[fail?r.proneThreshold:r.proneThreshold-1,...dice];
  const hit=act(s,id,faces).result.state;
  const dmg=Math.floor(Math.floor((count*2+stats.damageBonus)*(r.save?.mode==='damage'&&!fail?0.5:1))*mult);
  assert.equal(summary(hit).pokemon.b.hp,200-dmg,id);
  assert.equal(prone(hit,'b'),fail,id);assert.equal(summary(hit).pokemon.a.pp[id],2);
 }
}
for(const [species,factor] of [['squirtle',1],['onix',2]]){
 const s=create({a:{moves:['grass-knot']},b:{species}}),r=compiledDirectMoves['grass-knot'];
 const hp=summary(s).pokemon.b.hp,hit=act(s,'grass-knot',[19,...Array(factor).fill(2)]).result.state;
 const stats=getMoveStats(1,scores,registry.getMove('grass-knot').movePower,registry.getSpecies('exeggcute').types,'grass');
 assert.equal(hp-summary(hit).pokemon.b.hp,Math.floor((factor*2+stats.damageBonus)*typeMultiplier('grass',registry.getSpecies(species))));
}
let s=create({a:{moves:['headbutt','water-gun']}});s=act(s,'headbutt',[19,2]).result.state;assert(prone(s,'b'));s=end(s,'a');
assert.equal(statusRestrictions(s.combatants.find(c=>c.id==='b')).movementMultiplier,0.5);
const bad=act(s,'tackle',[19,1],'b','a');assert.equal(bad.result.events.attackBreakdown.accuracy.condition,'disadvantage');
const remaining=summary(s).turn.movement.b;
assert.equal(decideEnemy({...s,initiative:s.initiative.map(slot=>({...slot,combatantIds:[slot.id]})),rules:{...s.rules,activePokemonLimit:6}},registry,'b',{}, {minX:0,maxX:60,minY:0,maxY:60},'normal').kind,'stand');
s=command(s,{action:'stand',actorId:'b'}).result.state;assert(!prone(s,'b'));assert.equal(summary(s).turn.movement.b,remaining-15);assert.equal(summary(s).turn.resources.actionAvailable,true);
assert.throws(()=>command(s,{action:'stand',actorId:'b'}),/Not prone/);
for(const [distance,expected] of [[5,'advantage'],[20,'disadvantage']]){
 const x=create({a:{moves:['water-gun']},b:{position:{x:distance,y:0,elevation:0},modifiers:[{kind:'prone',expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]}});
 const result=act(x,'water-gun',expected==='advantage'?[1,19,2]:[19,1]);
 assert.equal(result.result.events.attackBreakdown.accuracy.condition,expected);
}
console.log('Prone family: six moves x four level bands, saves and thresholds, size scaling, standing cost, AI and attack conditions PASS');
