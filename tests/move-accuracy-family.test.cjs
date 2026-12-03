const assert=require('node:assert/strict');
const {registry,batch,create,command,summary}=require('../scripts/move-sandbox.cjs');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const {typeMultiplier}=require('../src/engine/core/resolution.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const {effectiveScores}=require('../src/engine/core/advanced-modifiers.ts');
const scores={str:10,dex:10,con:10,int:10,wis:10,cha:10};
const cases=[];
const end={expiresRound:Number.MAX_SAFE_INTEGER};
for(const id of ['aerial-ace','aura-sphere','magical-leaf','magnet-bomb','shadow-punch','smart-strike'])for(const [i,level] of [1,5,10,17].entries()){
 const rule=compiledDirectMoves[id],[count]=rule.dice[i].split('d').map(Number),stats=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,rule.type),amount=Math.floor((count*2+stats.damageBonus)*typeMultiplier(rule.type,registry.getSpecies('squirtle')));
 cases.push({name:id+' '+level,a:{level,moves:[{id,pp:3}],modifiers:[{kind:'next-attack-disadvantage',...end}]},b:{ac:40},steps:[{command:{action:'attack',actorId:'a',moveId:id},faces:Array(count).fill(2),expect:{'events.attackBreakdown.automaticHit':true,'events.attackBreakdown.accuracy.rolls':[],'events.attackBreakdown.accuracy.critical':false,'state.pokemon.b.hp':200-amount,'state.pokemon.a.pp':{[id]:2},'state.pokemon.a.modifiers.0.kind':'next-attack-disadvantage'}}]});
}
for(const id of ['chip-away','sacred-sword','secret-sword'])for(const [i,level] of [1,5,10,17].entries()){
 const [count]=compiledDirectMoves[id].dice[i].split('d').map(Number);
 cases.push({name:id+' '+level,a:{level,moves:[{id,pp:3}]},b:{ac:10,modifiers:[{kind:'iron-defense',...end},{kind:'minimize',...end},{kind:'persistent-ac-penalty',amount:1,...end}]},steps:[{command:{action:'attack',actorId:'a',moveId:id},faces:[8,...Array(count).fill(2),20],expect:{'events.attackBreakdown.accuracy.ac':9,'events.attackBreakdown.accuracy.hit':true,'state.pokemon.a.pp':{[id]:2}}}]});
}
for(const [id,threshold,kind] of [['iron-tail',19,'ac'],['rock-smash',19,'ac'],['octazooka',18,'attack']])for(const [i,level] of [1,5,10,17].entries()){
 const [count]=compiledDirectMoves[id].dice[i].split('d').map(Number);
 for(const proc of [true,false])cases.push({name:id+' '+level+' '+proc,a:{level,moves:[{id,pp:3}]},steps:[{command:{action:'attack',actorId:'a',moveId:id},faces:[proc?threshold:threshold-1,...Array(count).fill(2)],expect:{'state.pokemon.b.ac':proc&&kind==='ac'?9:10,'state.pokemon.a.pp':{[id]:2},'state.pokemon.b.modifiers':proc?[{kind:'persistent-'+kind+'-penalty',amount:1,moveId:id,...end,...(id==='rock-smash'?{expiresOnTurn:true}:{})}]:[]}}]});
}
const r=batch(cases);assert.equal(r.failed,0,JSON.stringify(r.results.filter(x=>!x.pass),null,2));
for(const id of ['ancient-power','silver-wind']){
 let s=create({a:{moves:[{id,pp:10}]},b:{maxHP:1000}});
 for(let i=1;i<=6;i++){
  const hit=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:id},{faces:[19,2]});s=hit.result.state;
  assert.equal(s.combatants.find(c=>c.id==='a').modifiers.filter(m=>m.kind==='all-score-boost').length,Math.min(i,5));
  assert.deepEqual(effectiveScores(s.combatants.find(c=>c.id==='a')),Object.fromEntries(Object.keys(scores).map(k=>[k,10+Math.min(i,5)])));
  s=command(s,{action:'end-turn',actorId:'a'}).result.state;s=command(s,{action:'end-turn',actorId:'b'}).result.state;
 }
}
console.log('Guaranteed attacks, AC bypass, persistent penalties and all-score scaling: '+r.passed+' sandbox scenarios plus two six-turn caps PASS');
