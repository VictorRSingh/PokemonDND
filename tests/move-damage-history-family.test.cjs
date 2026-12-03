const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

const at=x=>({x,y:0,elevation:0});
const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const end=actorId=>({action:'end-turn',actorId});
const attack=(moveId,actorId='a',targetId='b')=>({action:'attack',actorId,targetId,moveId});
const strike=(s,moveId,faces=[19,6],actorId='a',targetId='b')=>command(s,attack(moveId,actorId,targetId),{faces}).result;
const next=(s,id)=>command(s,end(id)).result.state;

for(const [level,count,sides] of [[1,1,10],[5,2,8],[10,5,4],[17,4,8]]){
 const initial=create({
  a:{level,species:'rattata',moves:['assurance'],scores:{str:14,dex:14}},
  b:{species:'rattata',tempHP:10},
  extra:[{id:'c',side:0,spec:{species:'rattata',moves:['tackle'],position:at(10)}}],
  initiative:[15,1,20]
 });
 const wounded=strike(initial,'tackle',[19,6],'c','b').state;
 assert.equal(actor(wounded,'b').currentHP,200);
 assert(actor(wounded,'b').temporaryHP<10);
 const boosted=strike(next(wounded,'c'),'assurance',[19,...Array(count*2).fill(sides)]);
 assert.equal(boosted.events.attackBreakdown.damage.final,count*2*sides+2);
 const clean=strike(next(initial,'c'),'assurance',[19,...Array(count).fill(sides)]);
 assert.equal(clean.events.attackBreakdown.damage.final,count*sides+2);
 const later=['c','a','b','c'].reduce((s,id)=>next(s,id),wounded);
 assert.equal(strike(later,'assurance',[19,...Array(count).fill(sides)]).events.attackBreakdown.damage.final,count*sides+2);
}

for(const [moveId,tiers] of [
 ['avalanche',[[1,10],[2,8],[5,4],[4,8]]],
 ['payback',[[1,8],[2,6],[4,4],[3,10]]]
]){
 for(const [index,level] of [1,5,10,17].entries()){
  const initial=create({
   a:{level,species:'rattata',moves:[moveId],scores:{str:14,dex:14}},
   b:{species:'rattata'},initiative:[1,20]
  });
  const [count,sides]=tiers[index];
  const damaged=strike(initial,'tackle',[19,6],'b','a').state;
  const faces=Array(count*(moveId==='payback'?2:1)).fill(sides);
  const result=strike(next(damaged,'b'),moveId,[19,...faces]);
  assert.equal(result.events.attackBreakdown.damage.final,moveId==='payback'?count*2*sides+2:(count*sides+2)*2);
  assert.equal(result.events.attackBreakdown.damage.rolls[0].faces.length,faces.length);
  assert.equal(actor(result.state,'a').pokemon.learnedMoves[0].pp.remaining,
   actor(initial,'a').pokemon.learnedMoves[0].pp.remaining-1);
  const later=['b','a','b'].reduce((s,id)=>next(s,id),damaged);
  assert.equal(strike(later,moveId,[19,...Array(count).fill(sides)]).events.attackBreakdown.damage.final,count*sides+2);
 }

 const extra=create({a:{moves:[moveId]},b:{species:'rattata',position:at(5)},extra:[
  {id:'c',side:1,spec:{moves:['water-gun'],position:at(10)}}
 ],initiative:[5,20,15]});
 const damaged=strike(extra,'tackle',[19,6],'b','a').state;
 const afterIntervening=next(next(damaged,'b'),'c');
 const longerWindow=strike(afterIntervening,moveId);
 assert.equal(longerWindow.events.attackBreakdown.damage.final,moveId==='payback'?6:12);
 const differentSource=strike(next(next(extra,'b'),'c'),moveId);
 assert.equal(differentSource.events.attackBreakdown.damage.final,6);
 const wrongSource=strike(next(strike(next(extra,'b'),'water-gun',[19,6],'c','a').state,'c'),moveId);
 assert.equal(wrongSource.events.attackBreakdown.damage.final,6);
}

const route=create({a:{moves:['avalanche']},b:{species:'rattata',moves:['tackle']},initiative:[1,20]});
const moving=next(route,'b');
const hit=command(moving,{action:'move',actorId:'a',path:[at(-5)],reactions:[{actorId:'b',moveId:'tackle'}]},{faces:[19,6]}).result.state;
assert.equal(actor(hit,'a').damageHistory.sources[0].id,'b');
assert.equal(strike(hit,'avalanche').events.attackBreakdown.damage.final,12);
const missed=command(moving,{action:'move',actorId:'a',path:[at(-5)],reactions:[{actorId:'b',moveId:'tackle'}]},{faces:[1]}).result.state;
assert.equal(actor(missed,'a').damageHistory,undefined);
assert.equal(strike(missed,'avalanche').events.attackBreakdown.damage.final,6);

const hazard=create({a:{moves:['assurance']},terrain:{'5,0':'hazard'},initiative:[1,20]});
const hazardHit=next(hazard,'b');
assert.deepEqual(actor(hazardHit,'b').damageHistory,{round:1,sources:[]});
assert.equal(strike(hazardHit,'assurance',[19,6,6]).events.attackBreakdown.damage.final,12);

const manual=create({a:{moves:['payback']},initiative:[1,20]});
const ruled=command(manual,{action:'ruling',actorId:'b',targetId:'a',moveId:'tackle',amount:1,reason:'Fixture'}).result.state;
assert.equal(strike(next(ruled,'b'),'payback',[19,6,6]).events.attackBreakdown.damage.final,12);
console.log('Assurance, Avalanche and Payback: four tiers, temporary HP, source and turn windows, opportunity attacks and replay PASS');
