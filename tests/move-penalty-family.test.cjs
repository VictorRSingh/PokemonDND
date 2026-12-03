const assert=require('node:assert/strict');
const {registry,batch,create,command,summary}=require('../scripts/move-sandbox.cjs');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const {typeMultiplier}=require('../src/engine/core/resolution.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const cases=[];
for(const [id,threshold,kind] of [['crunch',18,'ac'],['liquidation',18,'ac'],['razor-shell',18,'ac'],['shadow-bone',18,'ac'],['play-rough',19,'attack'],['trop-kick',16,'attack']]){
 for(const [i,level] of [1,5,10,17].entries()){
  const rule=compiledDirectMoves[id],[count]=rule.dice[i].split('d').map(Number);
  for(const proc of [true,false]){
   const steps=[{command:{action:'attack',actorId:'a',moveId:id},faces:[proc?threshold:threshold-1,...Array(count).fill(2)],expect:{'state.pokemon.b.ac':kind==='ac'&&proc?9:10,'state.pokemon.a.pp':{[id]:2}}}];
   if(kind==='attack')steps.push({command:{action:'end-turn',actorId:'a'},faces:[]},{command:{action:'attack',actorId:'b',moveId:'tackle'},faces:[19,2],expect:{'events.attackBreakdown.accuracy.modifier':proc?1:2}});
   cases.push({name:id+' '+level+' '+proc,a:{level,moves:[{id,pp:3}]},steps});
  }
 }
}
for(const id of ['false-swipe','hold-back'])for(const level of [1,5,10,17])cases.push({name:id+' '+level,a:{level,moves:[{id,pp:3}]},b:{hp:2,tempHP:2},steps:[{command:{action:'attack',actorId:'a',moveId:id},policy:'max',expect:{'state.pokemon.b.hp':1,'state.pokemon.b.tempHP':0,'state.status':'active'}}]});
for(const id of ['jump-kick','high-jump-kick'])for(const level of [1,5,10,17])cases.push({name:id+' '+level,a:{level,moves:[{id,pp:3}]},steps:[{command:{action:'attack',actorId:'a',moveId:id},faces:[1],expect:{'state.pokemon.a.hp':199,'state.pokemon.b.hp':200,'events.attackBreakdown.recoilDamage':1,'state.pokemon.a.pp':{[id]:2}}}]});
for(const id of ['dynamic-punch','inferno'])for(const [i,level] of [1,5,10,17].entries()){
 const [count]=compiledDirectMoves[id].dice[i].split('d').map(Number);cases.push({name:id+' '+level,a:{level,moves:[{id,pp:3}]},steps:[{command:{action:'attack',actorId:'a',moveId:id},faces:[15,...Array(count).fill(2)],expect:{[id==='inferno'?'state.pokemon.b.nonvolatile':'state.pokemon.b.volatile']:id==='inferno'?'burned':['confused']}}]});
}
for(const [i,level] of [1,5,10,17].entries()){
 const rule=compiledDirectMoves['oblivion-wing'],[count]=rule.dice[i].split('d').map(Number);
 cases.push({name:'oblivion-wing '+level,a:{level,hp:100,moves:[{id:'oblivion-wing',pp:3}]},steps:[{command:{action:'attack',actorId:'a',moveId:'oblivion-wing'},faces:[19,...Array(count).fill(2)],expect:{'state.pokemon.a.hp':100+count*2,'state.pokemon.b.hp':200-count*2,'events.attackBreakdown.hpRestored':count*2}}]});
}
const r=batch(cases);assert.equal(r.failed,0,JSON.stringify(r.results.filter(x=>!x.pass),null,2));
// Repeat a penalty across real turns: shared cap, source-specific expiration.
let s=create({a:{moves:[{id:'crunch',pp:10}]},b:{maxHP:1000}});
for(let i=1;i<=6;i++){
 const hit=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'crunch'},{faces:[19,2,2]});s=hit.result.state;
 assert.equal(summary(s).pokemon.b.ac,10-Math.min(i,5));
 s=command(s,{action:'end-turn',actorId:'a'}).result.state;s=command(s,{action:'end-turn',actorId:'b'}).result.state;
}
console.log('Permanent penalty, nonlethal, missed-kick, guaranteed-status and drain family: '+r.passed+' sandbox scenarios plus six-turn cap PASS');
