const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {nextOffensePenalty}=require('../src/engine/core/next-attack-effects.ts');

const at=x=>({x,y:0,elevation:0});
const actor=(s,id)=>s.combatants.find(p=>p.id===id);
const penalized=s=>actor(s,'b').modifiers?.some(m=>m.kind===nextOffensePenalty)??false;
const end=actorId=>({action:'end-turn',actorId});
const use=(moveId,actorId='a',targetId='b')=>({action:'attack',actorId,targetId,moveId});
const cases=[
 ['leaf-tornado',15,[[1,10],[2,8],[5,4],[4,8]]],
 ['mud-bomb',null,[[1,10],[2,8],[5,4],[4,8]]],
 ['night-daze',13,[[2,6],[2,8],[4,6],[6,6]]]
];
function ready(moveId,level=1,b={},a={}){
 return create({a:{level,species:'rattata',moves:[moveId],...a},b:{
  species:'rattata',moves:['tackle','hypnosis','harden'],position:at(40),...b
 },initiative:[20,1]});
}
for(const [id,threshold,tiers] of cases){
 for(const [index,level] of [1,5,10,17].entries()){
  const start=ready(id,level);
  const [count,sides]=tiers[index];
  const damage=Array(count).fill(sides);
  const triggered=command(start,use(id),{faces:threshold===null?[19,...damage,1]:[threshold,...damage]});
  assert.equal(triggered.result.events.attackBreakdown.damage.final,count*sides);
  assert.equal(actor(triggered.result.state,'b').currentHP,200-count*sides);
  assert.equal(actor(triggered.result.state,'a').pokemon.learnedMoves[0].pp.remaining,4);
  assert.equal(triggered.result.state.turn.resources.actionAvailable,false);
  assert(penalized(triggered.result.state));
  const resisted=command(start,use(id),{faces:threshold===null?[19,...damage,20]:[threshold-1,...damage]});
  assert(!penalized(resisted.result.state));
  assert(!penalized(command(start,use(id),{faces:[1]}).result.state));
 }
 const faces=threshold===null?[19,6,1]:[threshold,...(id==='night-daze'?[6,6]:[6])];
 const mist=ready(id,1,{modifiers:[{kind:'mist',expiresRound:5}]});
 assert(!penalized(command(mist,use(id),{faces}).result.state));
 const highAC=ready(id,1,{ac:30});
 assert(!penalized(command(highAC,use(id),{faces:[threshold??19]}).result.state));
 assert.throws(()=>command(ready(id,1,{}, {position:at(-5)}),use(id),{faces}),/range|eligible target/i);
 const earlier=command(ready(id,1,{position:at(5)}),use(id),{faces}).result.state;
 const turn=command(earlier,end('a')).result.state;
 const buff=command(turn,use('harden','b','b'),{faces:[1]}).result.state;
 assert(penalized(buff));
 const swing=command(buff,use('tackle','b','a'),{faces:[18,1]}).result;
 assert.equal(swing.events.attackBreakdown.accuracy.condition,'disadvantage');
 assert(!penalized(swing.state));
 const saved=command(turn,use('hypnosis','b','a'),{faces:[1,20]});
 assert.match(saved.rolls[0].label,/advantage d20/);
 assert(!penalized(saved.result.state));
 assert.equal(actor(saved.result.state,'a').volatile.length,0);
}
console.log('Leaf Tornado, Mud Bomb and Night Daze: four tiers, range, natural thresholds, CON saves, Mist, PP and one-move replay PASS');
