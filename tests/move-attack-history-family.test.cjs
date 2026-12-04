const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

const at=x=>({x,y:0,elevation:0});
const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const next=(s,actorId)=>command(s,{action:'end-turn',actorId}).result.state;
const use=(moveId,actorId='a',targetId='b')=>({action:'attack',actorId,targetId,moveId});
const pledge=['fire-pledge','grass-pledge','water-pledge'];

for(const [index,moveId] of pledge.entries()){
 const lead=pledge[(index+1)%pledge.length];
 for(const [level,count,sides] of [[1,2,6],[5,2,8],[10,4,6],[17,6,6]]){
  const initial=create({
   a:{moves:[moveId],level,species:'rattata',scores:{str:14}},
   b:{species:'rattata',position:at(5)},
   extra:[
    {id:'c',side:0,spec:{moves:[lead],position:at(-5)}},
    {id:'d',side:1,spec:{species:'rattata',position:at(10)}}
   ],initiative:[15,8,20,4]
  });
  const first=command(initial,use(lead,'c','d'),{faces:[19,6,6]}).result.state;
  assert.deepEqual(actor(first,'c').pledgeHits,{round:1,moves:[lead]});
  const second=command(next(first,'c'),use(moveId),{faces:Array(count).fill(sides)});
  assert.equal(second.result.events.attackBreakdown.automaticHit,true);
  assert.equal(second.result.events.attackBreakdown.damage.final,count*sides+2);
  assert.equal(second.rolls.length,count);
  assert.equal(actor(second.result.state,'a').pokemon.learnedMoves[0].pp.remaining,4);
  assert.equal(second.result.state.turn.resources.actionAvailable,false);
  const miss=command(initial,use(lead,'c','d'),{faces:[1]}).result.state;
  const noChain=command(next(miss,'c'),use(moveId),{faces:[1]}).result;
  assert.equal(noChain.events.attackBreakdown.automaticHit,undefined);
  assert.equal(noChain.events.attackBreakdown.accuracy.hit,false);
  const oldRound=['c','a','b','d','c'].reduce((s,id)=>next(s,id),first);
  assert.equal(command(oldRound,use(moveId),{faces:[1]}).result.events.attackBreakdown.accuracy.hit,false);
 }
}

const samePledge=create({a:{moves:['fire-pledge']},extra:[
 {id:'c',side:0,spec:{moves:['fire-pledge'],position:at(-5)}}
],initiative:[15,5,20]});
const previous=command(samePledge,use('fire-pledge','c'),{faces:[19,6,6]}).result.state;
assert.equal(command(next(previous,'c'),use('fire-pledge'),{faces:[1]}).result.events.attackBreakdown.accuracy.hit,false);

for(const [level,count,sides] of [[1,1,12],[5,2,8],[10,2,12],[17,6,6]]){
 const initial=create({a:{species:'rattata',level,scores:{str:14},moves:['tackle','stomping-tantrum','harden']},
  b:{species:'rattata'},initiative:[20,1]});
 const ordinary=command(initial,use('stomping-tantrum'),{faces:[19,...Array(count).fill(sides)]}).result;
 assert.equal(ordinary.events.attackBreakdown.damage.final,count*sides+2);
 const missed=command(initial,use('tackle'),{faces:[1]}).result.state;
 assert.equal(actor(missed,'a').lastAttackHit,false);
 const supported=command(missed,use('harden','a','a'),{faces:[1]}).result.state;
 assert.equal(actor(supported,'a').lastAttackHit,false);
 const boosted=command(next(next(supported,'a'),'b'),use('stomping-tantrum'),{faces:[19,...Array(count*2).fill(sides)]}).result;
 assert.equal(boosted.events.attackBreakdown.damage.final,count*2*sides+2);
 assert.equal(actor(boosted.state,'a').lastAttackHit,true);
 const following=command(next(next(boosted.state,'a'),'b'),use('stomping-tantrum'),{faces:[19,...Array(count).fill(sides)]}).result;
 assert.equal(following.events.attackBreakdown.damage.final,count*sides+2);
}
console.log('Fire Pledge, Grass Pledge, Water Pledge and Stomping Tantrum: four tiers, ally and round gates, miss history, PP and replay PASS');
