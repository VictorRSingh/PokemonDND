const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {nextOffensePenalty}=require('../src/engine/core/next-attack-effects.ts');

const at=(x,y=0)=>({x,y,elevation:0});
const actor=(s,id)=>s.combatants.find(p=>p.id===id);
const penalized=s=>actor(s,'a').modifiers?.some(m=>m.kind===nextOffensePenalty)??false;
const end=actorId=>({action:'end-turn',actorId});
const use=(moveId,targetId='b',areaPoint)=>({action:'attack',actorId:'a',targetId,moveId,...(areaPoint?{areaPoint}:{})});
const nextRound=s=>command(command(s,end('a')).result.state,end('b')).result.state;
const rows=[
 ['draco-meteor','DEX',at(15),[[5,4],[3,10],[5,8],[8,8]]],
 ['fleur-cannon','DEX',at(5),[[5,4],[3,10],[5,8],[8,8]]],
 ['overheat','DEX',undefined,[[5,4],[3,10],[5,8],[8,8]]],
 ['psycho-boost','WIS',at(5),[[5,6],[4,10],[6,10],[8,12]]]
];
function ready(moveId,level=1){
 return create({
  a:{level,species:'rattata',moves:[moveId,'pound','hypnosis','harden'],position:at(0)},
  b:{species:'rattata',position:at(5)},initiative:[20,1]
 });
}
for(const [id,save,point,tiers] of rows){
 for(const [index,level] of [1,5,10,17].entries()){
  const start=ready(id,level);
  const [count,sides]=tiers[index];
  const damage=Array(count).fill(sides);
  for(const [roll,expected] of [[1,count*sides],[20,Math.floor(count*sides/2)]]){
   const cast=command(start,use(id,'a',point),{faces:[roll,...damage]});
   assert.match(cast.rolls[0].label,new RegExp(save+' save.*normal'));
   assert.equal(cast.rolls.length,count+1);
   assert(cast.rolls.slice(1).every(r=>r.max===sides));
   assert.equal(actor(cast.result.state,'b').currentHP,200-expected);
   assert.equal(actor(cast.result.state,'a').currentHP,200);
   assert.equal(actor(cast.result.state,'a').pokemon.learnedMoves[0].pp.remaining,2+(id==='psycho-boost'?2:0));
   assert.equal(cast.result.state.turn.resources.actionAvailable,false);
   assert(penalized(cast.result.state));
  }
 }
 const cast=command(ready(id),use(id,'a',point),{policy:'min'}).result.state;
 const buff=command(cast,use('harden','a'),{faces:[1]}).result.state;
 assert(penalized(buff));
 const afterBuff=nextRound(buff);
 const attack=command(afterBuff,use('pound'),{faces:[18,1]}).result;
 assert.equal(attack.events.attackBreakdown.accuracy.condition,'disadvantage');
 assert.equal(attack.events.attackBreakdown.accuracy.hit,false);
 assert(!penalized(attack.state));
 const following=command(nextRound(attack.state),use('pound'),{faces:[1]}).result;
 assert.equal(following.events.attackBreakdown.accuracy.condition,'normal');
 const saved=command(afterBuff,use('hypnosis'),{faces:[1,20]});
 assert.match(saved.rolls[0].label,/advantage d20/);
 assert.equal(actor(saved.result.state,'b').volatile.length,0);
 assert(!penalized(saved.result.state));
 const recast=command(afterBuff,use(id,'a',point),{policy:'min'});
 assert.match(recast.rolls[0].label,/advantage d20/);
 assert.equal(actor(recast.result.state,'a').modifiers.filter(m=>m.kind===nextOffensePenalty).length,1);
}
const crowded=create({
 a:{species:'rattata',moves:['overheat','fleur-cannon']},
 b:{species:'rattata',position:at(10)},
 extra:[
  {id:'c',side:1,spec:{species:'rattata',position:at(15)}},
  {id:'d',side:1,spec:{species:'rattata',position:at(15,10)}}
 ],initiative:[20,15,10,5]
});
let round=command(crowded,use('overheat','a'),{policy:'min'}).result.state;
for(const id of ['a','b','c','d'])round=command(round,end(id)).result.state;
const line=command(round,use('fleur-cannon','a',at(5)),{faces:[1,20,20,1,4,4,4,4,4]});
assert.deepEqual(line.rolls.slice(0,4).map(r=>r.roller),Array(4).fill('Rattata'));
assert(line.rolls.slice(0,4).every(r=>/DEX save.*advantage/.test(r.label)));
assert.equal(actor(round,'b').currentHP-actor(line.result.state,'b').currentHP,10);
assert.equal(actor(round,'c').currentHP-actor(line.result.state,'c').currentHP,10);
assert.equal(actor(round,'d').currentHP,actor(line.result.state,'d').currentHP);
console.log('Draco Meteor, Fleur Cannon, Overheat and Psycho Boost: four tiers, area geometry, half saves, PP and one-move penalties with replay PASS');
