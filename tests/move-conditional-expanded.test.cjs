const assert=require('node:assert/strict');
const {registry,create,command,summary,batch}=require('../scripts/move-sandbox.cjs');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const {typeMultiplier}=require('../src/engine/core/resolution.ts');
const {effectiveScores}=require('../src/engine/core/advanced-modifiers.ts');
const cases=[];
const scores={str:14,dex:14,con:14,int:14,wis:14,cha:14};
const env=weather=>({weather,weatherUntil:10,terrain:'none',terrainUntil:0});
const mk=(id,level,a={},b={},extra={})=>({name:id+' '+level,a:{level,moves:[{id,pp:3}],...a},b,...extra});
const use=(id,faces,expect)=>({command:{action:'attack',actorId:'a',moveId:id},faces,expect});
for(const [i,level] of [1,5,10,17].entries()){
 let [count]=compiledDirectMoves.acrobatics.dice[i].split('d').map(Number);
 for(const held of [false,true]){
 const s=mk('acrobatics',level,held?{heldItemId:'fixture-item'}:{});s.steps=[use('acrobatics',[19,...Array(count).fill(2)],{'state.pokemon.b.hp':200-count*(held?1:2),'events.attackBreakdown.damage.preTypeMultiplier':held?0.5:undefined})];
 if(!held)delete s.steps[0].expect['events.attackBreakdown.damage.preTypeMultiplier'];cases.push(s);
 }
 for(const faster of [false,true]){
 const tier=Math.min(3,i+(faster?1:0)),[n,sides]=compiledDirectMoves['electro-ball'].dice[tier].split('d').map(Number),dice=n*(faster&&i===3?2:1);
 const s=mk('electro-ball',level,{speed:{walking:faster?40:20}});s.steps=[use('electro-ball',[19,...Array(dice).fill(2)],{'events.attackBreakdown.damage.rolls.0.sides':sides,'state.pokemon.b.hp':200-dice*4})];cases.push(s);
 }
 for(const id of ['heat-crash','heavy-slam']){
 const [n]=compiledDirectMoves[id].dice[i].split('d').map(Number),type=compiledDirectMoves[id].type;
 const s=mk(id,level,{species:'onix',scores});s.steps=[use(id,[19,...Array(n).fill(2)],{'events.attackBreakdown.damage.rolls.0.modifier':8,'state.pokemon.b.hp':200-Math.floor((n*2+8)*typeMultiplier(type,registry.getSpecies('squirtle')))})];cases.push(s);
 }
 for(const weather of ['clear','rain','sun']){
 const [n]=compiledDirectMoves.hurricane.dice[i].split('d').map(Number),s=mk('hurricane',level,{}, {},{rules:{weather:true},environment:env(weather)});
 s.steps=[use('hurricane',[...(weather==='clear'?[19]:[19,19]),...Array(n).fill(2)],{'events.attackBreakdown.accuracy.condition':weather==='rain'?'advantage':weather==='sun'?'disadvantage':'normal','state.pokemon.b.volatile':['confused']})];cases.push(s);
 }
 const [n]=compiledDirectMoves['brick-break'].dice[i].split('d').map(Number),s=mk('brick-break',level,{}, {modifiers:[{kind:'iron-defense',expiresRound:10},{kind:'harden',amount:20,expiresRound:10}]});
 s.steps=[use('brick-break',[19,...Array(n).fill(2)],{'state.pokemon.b.hp':200-n*2})];cases.push(s);
 const [wakeN]=compiledDirectMoves['wake-up-slap'].dice[i].split('d').map(Number),w=mk('wake-up-slap',level,{scores},{volatile:[{kind:'asleep',appliedRound:1,remainingRounds:3}]});w.steps=[use('wake-up-slap',[19,19,...Array(wakeN).fill(2)],{'state.pokemon.b.volatile':[],'events.attackBreakdown.damage.rolls.0.modifier':4})];cases.push(w);
 const [recoilN]=compiledDirectMoves['head-smash'].dice[i].split('d').map(Number),recoil=mk('head-smash',level);recoil.steps=[use('head-smash',[19,...Array(recoilN).fill(2)],{'state.pokemon.a.hp':200-recoilN,'events.attackBreakdown.recoilDamage':recoilN})];cases.push(recoil);
 for(const weather of ['clear','sandstorm']){
 const dice=[2,2,3,4][i],s=mk('shore-up',level,{hp:100,scores},{},{rules:{weather:true},environment:env(weather)});s.steps=[use('shore-up',Array(dice).fill(2),{'state.pokemon.a.hp':100+dice*2+(weather==='sandstorm'?4:2)})];cases.push(s);
 }
 for(const [face,kind] of [[1,'poisoned'],[2,'burned'],[3,'confused'],[4,'frozen'],[5,'paralyzed'],[6,'asleep']]){
 const [n]=compiledDirectMoves['secret-power'].dice[i].split('d').map(Number),s=mk('secret-power',level);
 s.steps=[use('secret-power',[19,...Array(n).fill(2),face],{[['confused','asleep'].includes(kind)?'state.pokemon.b.volatile':'state.pokemon.b.nonvolatile']:['confused','asleep'].includes(kind)?[kind]:kind})];cases.push(s);
 }
}
const result=batch(cases);assert.equal(result.failed,0,JSON.stringify(result.results.filter(x=>!x.pass),null,2));
for(const [level,count,sides] of [[1,2,8],[5,2,10],[10,3,10],[17,4,12]]){
 for(const [id,zoneKind,targetId] of [['floral-healing','grassy-terrain','b'],['shore-up','sandstorm','a']]){
  const base=create({rules:{terrain:true,weather:true},a:{level,scores,hp:50,moves:[id]},b:{hp:50}});
  const source=base.combatants.find(c=>c.id==='b');
  const concentration=zoneKind==='sandstorm';
  const prepared={...base,combatants:base.combatants.map(c=>c.id===source.id&&concentration?{...c,modifiers:[{kind:zoneKind,expiresRound:4}]}:c)};
  for(const [x,expiresRound,bonus] of [[0,4,4],[45,4,2],[0,1,2]]){
   const state={...prepared,zones:[{id:'fixture-zone',kind:zoneKind,ownerId:'b',point:{x,y:0,elevation:0},radius:40,expiresRound,createdTurn:1,concentration,triggered:[]}]};
   const result=command(state,{action:'attack',actorId:'a',targetId,moveId:id},{faces:Array(count).fill(sides)}).result.state;
   assert.equal(summary(result).pokemon[targetId].hp,50+count*sides+bonus,id);
  }
 }
}
// Heat Crash scales by each size category above the target. The bonus never
// goes below zero when the user is equal to or smaller than the target.
{
 const sizes=['tiny','small','medium','large','huge','gargantuan'];
 const bySize=Object.fromEntries(sizes.map(size=>[size,registry.species.find(p=>p.size===size)?.id]).filter(([,id])=>id));
 const user=registry.getSpecies('onix');assert.ok(user,'Onix fixture exists');
 for(const [targetSize,targetId] of [['tiny',bySize.tiny],['equal',user.id],['larger',bySize.gargantuan]]){
  const target=registry.getSpecies(targetId);assert.ok(target,`species fixture exists for ${targetSize}`);
  const difference=Math.max(0,sizes.indexOf(user.size)-sizes.indexOf(target.size));
  const state=create({a:{species:'onix',scores:{...scores,str:18},moves:['heat-crash']},b:{species:target.id}});
  const response=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'heat-crash'},{faces:[19,1]});
  const breakdown=response.result.events.attackBreakdown;
  assert.ok(breakdown,`Heat Crash attack recorded against ${targetSize}`);
  assert.equal(breakdown.damage.rolls[0].modifier,4+difference*4,`Heat Crash MOVE scaling against ${targetSize}`);
  assert.equal(breakdown.damage.subtotal,Math.max(0,1+4+difference*4),`Heat Crash damage floor against ${targetSize}`);
 }
}
let s=create({a:{moves:['v-create'],scores}});s=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'v-create'},{faces:[1]}).result.state;assert.equal(summary(s).pokemon.a.ac,8);s=command(s,{action:'end-turn',actorId:'a'}).result.state;assert.equal(summary(s).pokemon.a.ac,8);s=command(s,{action:'end-turn',actorId:'b'}).result.state;assert.equal(summary(s).pokemon.a.ac,10);
s=create({a:{moves:['superpower'],scores}});s=command(s,{action:'attack',actorId:'a',targetId:'b',moveId:'superpower'},{faces:[1]}).result.state;assert.equal(effectiveScores(s.combatants.find(c=>c.id==='a')).str,10);assert.equal(effectiveScores(s.combatants.find(c=>c.id==='a')).dex,10);assert.equal(effectiveScores(s.combatants.find(c=>c.id==='a')).con,14);
console.log('Handbook conditional expansion: '+result.passed+' scenarios plus self-effect expiry PASS');
