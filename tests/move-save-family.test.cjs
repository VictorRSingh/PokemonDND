const assert=require('node:assert/strict');
const {registry,create,command,run,batch,summary}=require('../scripts/move-sandbox.cjs');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const {typeMultiplier}=require('../src/engine/core/resolution.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const {PendingDice}=require('../src/engine/core/random.ts');
const scores={str:10,dex:10,con:10,int:10,wis:10,cha:10};
const cases=[];
for(const [id,ability,status,range] of [['confide','WIS','confused',40],['grass-whistle','WIS','asleep',30],['lovely-kiss','CHA','asleep',60],['poison-powder','CON','poisoned',40],['sleep-powder','CON','asleep',40],['sweet-kiss','CHA','confused',5]]){
 for(const level of [1,5,10,17])for(const success of [false,true]){
  cases.push({name:id+' '+level+' '+success,a:{level,moves:[{id,pp:3}]},steps:[{command:{action:'attack',actorId:'a',moveId:id},faces:[success?20:1],expect:{'state.pokemon.a.pp':{[id]:2},'state.turn.resources.actionAvailable':false,'state.pokemon.b.hp':200,[status==='poisoned'?'state.pokemon.b.nonvolatile':'state.pokemon.b.volatile']:status==='poisoned'?(success?null:status):(success?[]:[status])}}]});
 }
}
for(const [id,ability,status] of [['aurora-beam','CON','frozen'],['nuzzle','CON','paralyzed'],['sludge','CON','poisoned'],['mirror-shot','CON','next-attack-disadvantage'],['psybeam','WIS','confused']]){
 const source=require('../public/data/move_list.json').find(m=>m.name.toLowerCase().replace(/ /g,'-')===id);
 const dice=[source.description.match(/\d+d\d+(?=\s*\+\s*MOVE)/i)[0],...source.higher_levels.match(/\d+d\d+/g)];
 for(const [index,level] of [1,5,10,17].entries())for(const success of [false,true]){
  const [count,sides]=dice[index].split('d').map(Number),rolls=Array(count).fill(2),type=source.type.toLowerCase(),stats=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,type);
  const amount=Math.floor(Math.floor((count*2+stats.damageBonus)*(id==='psybeam'&&success?0.5:1))*typeMultiplier(type,registry.getSpecies('squirtle')));
  const spec={name:id+' '+level+' '+success,a:{level,moves:[{id,pp:3}]},steps:[{command:{action:'attack',actorId:'a',moveId:id},faces:id==='psybeam'?[success?20:1,...rolls]:[19,...rolls,success?20:1],expect:{'state.pokemon.a.pp':{[id]:2},'state.turn.resources.actionAvailable':false,'state.pokemon.b.hp':200-amount}}]};
  if(status==='next-attack-disadvantage')spec.steps[0].expect['state.pokemon.b.modifiers']=success?[]:[{kind:status,expiresRound:Number.MAX_SAFE_INTEGER}];
  else spec.steps[0].expect[status==='confused'?'state.pokemon.b.volatile':'state.pokemon.b.nonvolatile']=status==='confused'?(success?[]:[status]):(success?null:status);
  cases.push(spec);
 }
 if(id!=='psybeam')cases.push({name:id+' miss',a:{moves:[{id,pp:3}]},steps:[{command:{action:'attack',actorId:'a',moveId:id},faces:[1],expect:{'state.pokemon.b.hp':200,'state.pokemon.b.nonvolatile':null,'state.pokemon.b.modifiers':[]}}]});
}
const results=batch(cases);assert.equal(results.failed,0,JSON.stringify(results.results.filter(r=>!r.pass),null,2));
const s=create({a:{moves:['nuzzle']}}),before=JSON.stringify(s),cmd={action:'attack',actorId:'a',targetId:'b',moveId:'nuzzle'};
assert.throws(()=>command(s,cmd,{faces:[19,2]}),PendingDice);assert.equal(JSON.stringify(s),before);
console.log('Save family: '+results.passed+' sandbox assertions across four level bands, pending dice rollback and replay PASS');
