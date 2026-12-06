const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {compiledAreaMoves}=require('../src/engine/core/compiled-area-moves.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const {typeMultiplier}=require('../src/engine/core/resolution.ts');
const {decideEnemy}=require('../src/engine/core/combat-ai.ts');

const at=(x,y=0,elevation=0)=>({x,y,elevation});
const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const point=at(25);
const stats={str:10,dex:10,con:10,int:10,wis:10,cha:10};
for(const [moveId,rule] of Object.entries(compiledAreaMoves).filter(([,rule])=>rule.pointRange!==undefined&&!rule.lineWidth&&!rule.cloud&&!rule.cone&&!rule.explosion)){
 const move=registry.getMove(moveId);
 for(const [tier,level] of [1,5,10,17].entries()){
  const state=create({
   a:{level,moves:[{id:moveId,pp:3}],position:at(Math.max(-30,point.x-rule.pointRange))},
   b:{position:at(25,5),maxHP:500},
   extra:[
    {id:'c',side:0,spec:{species:'squirtle',position:at(25,-5),maxHP:500}},
    {id:'d',side:1,spec:{position:at(-30,20),maxHP:500}}
   ],
   initiative:[20,1,2,3]
  });
  const input={action:'attack',actorId:'a',targetId:'a',moveId,areaPoint:point};
  const [count,sides]=rule.dice?.[tier]?.split('d').map(Number)??[0,0];
  const result=command(state,input,{faces:[1,20,...Array(count).fill(2)]}).result;
  const source=actor(result.state,'a'),failed=actor(result.state,'b'),passed=actor(result.state,'c');
  const bonus=getMoveStats(level,stats,move.movePower,registry.getSpecies('exeggcute').types,rule.type).damageBonus;
  const subtotal=count?count*2+bonus:0;
  const mult=typeMultiplier(rule.type,registry.getSpecies('squirtle'));
  assert.equal(failed.currentHP,500-Math.floor(subtotal*mult),moveId);
  assert.equal(passed.currentHP,500-Math.floor(Math.floor(subtotal/2)*mult),moveId);
  assert.equal(actor(result.state,'d').currentHP,500);
  assert.equal(source.pokemon.learnedMoves[0].pp.remaining,2);
  assert.equal(result.state.turn.resources.actionAvailable,false);
  if(rule.status==='prone')assert(failed.modifiers.some(m=>m.kind==='prone'));
  else if(rule.status)assert.equal(failed.nonvolatile.kind,rule.status,moveId);
  assert.equal(passed.nonvolatile,undefined);
  if(rule.doublePoison)assert.equal(failed.nonvolatile.poisonDamageMultiplier,2);
  if(count)assert.throws(()=>command(state,input,{faces:[1,20,sides+1]}),/Invalid physical/);
  assert.throws(()=>command(state,{...input,areaPoint:undefined}),/legal area point/);
  assert.throws(()=>command(state,{...input,areaPoint:at(26)}),/legal area point/);
 }
}
const area=create({a:{moves:['flame-burst'],position:at(0)},b:{position:at(25)},extra:[{id:'c',side:0,spec:{position:at(0,5)}}],initiative:[20,1,2]});
const ai=decideEnemy(area,registry,'a',{}, {minX:-30,maxX:40,minY:-30,maxY:40},'normal');
assert.equal(ai.kind,'attack');
assert.equal(ai.moveId,'flame-burst');
assert.deepEqual(ai.areaPoint,at(25));
const casterHit=create({a:{moves:['waterfall'],position:at(20)},b:{position:at(25)},initiative:[20,1]});
const splash=command(casterHit,{action:'attack',actorId:'a',targetId:'a',moveId:'waterfall',areaPoint:at(25)},{faces:[1,20,6,6]}).result.state;
assert(actor(splash,'a').currentHP<200);
assert(actor(splash,'a').modifiers.some(m=>m.kind==='prone'));
const wall=create({a:{moves:['flame-burst']},b:{position:at(25)},terrain:Object.fromEntries([-5,0,5].map(y=>['10,'+y,'wall']))});
assert.throws(()=>command(wall,{action:'attack',actorId:'a',targetId:'a',moveId:'flame-burst',areaPoint:at(25)}),/legal area point/);
console.log('Point-centred save areas: four tiers, empty centres, radius, wall rejection, allies, caster, riders, AI and replay PASS');

for(const [moveId,rule] of Object.entries(compiledAreaMoves).filter(([,rule])=>rule.lineWidth&&!rule.statusOnly&&!rule.charge)){
 for(const [tier,level] of [1,5,10,17].entries()){
  const state=create({
   a:{level,moves:[{id:moveId,pp:3}]},
   b:{position:at(25),maxHP:500},
   extra:[
    {id:'c',side:0,spec:{species:'squirtle',position:at(15),maxHP:500}},
    {id:'d',side:1,spec:{position:at(15,5),maxHP:500}},
    {id:'e',side:1,spec:{position:at(-5),maxHP:500}}
   ],
   initiative:[20,1,2,3,4]
  });
  const input={action:'attack',actorId:'a',targetId:'a',moveId,areaPoint:at(5)};
  const count=Number(rule.dice?.[tier]?.split('d')[0]??0);
  const result=command(state,input,{faces:[1,20,...Array(count).fill(2)]}).result;
  const source=actor(result.state,'a'),failed=actor(result.state,'b'),passed=actor(result.state,'c');
  const bonus=getMoveStats(level,stats,registry.getMove(moveId).movePower,registry.getSpecies('exeggcute').types,rule.type).damageBonus;
  const subtotal=count?count*2+bonus:0;
  const mult=typeMultiplier(rule.type,registry.getSpecies('squirtle'));
  assert.equal(failed.currentHP,500-Math.floor(subtotal*mult),moveId);
  assert.equal(passed.currentHP,500-Math.floor(Math.floor(subtotal/2)*mult),moveId);
  assert.equal(actor(result.state,'d').currentHP,500);
  assert.equal(actor(result.state,'e').currentHP,500);
  assert.equal(source.currentHP,200-Math.floor(subtotal*(rule.recoilShared??0)));
  assert.equal(source.pokemon.learnedMoves[0].pp.remaining,2);
  if(rule.status==='confused')assert(failed.volatile.some(m=>m.kind==='confused'));
  else if(rule.status==='prone')assert(failed.modifiers.some(m=>m.kind==='prone'));
  else if(rule.status)assert.equal(failed.nonvolatile.kind,rule.status,moveId);
  assert.equal(passed.nonvolatile,undefined);
  assert.throws(()=>command(state,{...input,areaPoint:at(0)}),/legal area point/);
 }
}
console.log('Directional save areas: four tiers, full line after adjacent aim, allies, width, no backward splash, riders and replay PASS');

{
 const rule=compiledAreaMoves['dragon-rage'];
 assert.equal(rule.radius,100);
 assert.equal(rule.pointRange,100);
 assert.equal(rule.lineWidth,5);
 assert.equal(rule.ability,'dex');
 assert.equal(rule.half,true);
 assert.deepEqual(rule.dice,['2d10','3d8','4d10','7d8']);
 for(const [tier,level] of [1,5,10,17].entries()){
  const state=create({
   a:{level,moves:[{id:'dragon-rage',pp:3}],position:at(0)},
   b:{position:at(40),maxHP:500},
   extra:[{id:'c',side:0,spec:{species:'squirtle',position:at(35),maxHP:500}}],
   initiative:[20,1,2]
  });
  const input={action:'attack',actorId:'a',targetId:'a',moveId:'dragon-rage',areaPoint:at(40)};
  const count=Number(rule.dice[tier].split('d')[0]);
  const result=command(state,input,{faces:[1,20,...Array(count).fill(2)]}).result;
  const full=actor(result.state,'b'),half=actor(result.state,'c');
  const bonus=getMoveStats(level,stats,registry.getMove('dragon-rage').movePower,registry.getSpecies('exeggcute').types,rule.type).damageBonus;
  const damage=count*2+bonus;
  assert.equal(full.currentHP,500-damage,`Dragon Rage tier ${level}: failed DEX save takes full damage`);
  assert.equal(half.currentHP,500-Math.floor(Math.floor(damage/2)*typeMultiplier(rule.type,registry.getSpecies('squirtle'))),`Dragon Rage tier ${level}: successful DEX save takes half damage`);
  assert.equal(actor(result.state,'a').pokemon.learnedMoves[0].pp.remaining,2);
  assert.throws(()=>command(state,{...input,areaPoint:at(45)}),/legal area point/,'Dragon Rage aim point outside the grid is rejected');
 }
}
console.log('Dragon Rage: 100-foot line endpoint, DEX save, half damage and all four dice tiers PASS');

const cylinder=create({
 a:{moves:['lava-plume']},
 b:{position:at(20)},
 extra:[{id:'c',side:1,spec:{position:at(25)}}],
 initiative:[20,1,2]
});
const flying={...cylinder,combatants:cylinder.combatants.map(p=>p.id==='a'?p:{...p,position:at(20,0,p.id==='b'?40:45)})};
const plume=command(flying,{action:'attack',actorId:'a',targetId:'a',moveId:'lava-plume',areaPoint:at(20)},{faces:[1,2,2]}).result.state;
assert.equal(actor(plume,'b').nonvolatile.kind,'burned');
assert.equal(actor(plume,'c').nonvolatile,undefined);
assert.equal(actor(plume,'c').currentHP,200);

{
 const state=create({
  a:{moves:['psywave']},b:{species:'ditto',position:at(40)},
  extra:[{id:'ally',side:0,spec:{species:'ditto',position:at(15)}},{id:'off-line',side:1,spec:{position:at(15,5)}}],
  initiative:[20,1,2,3]
 });
 const input={action:'attack',actorId:'a',targetId:'a',moveId:'psywave',areaPoint:at(5)};
 const {state:result}=command(state,input,{faces:[20,1]}).result;
 assert(actor(result,'b').volatile.some(m=>m.kind==='confused'));
 for(const id of ['a','ally','off-line'])assert.deepEqual(actor(result,id).volatile,[]);
 for(const id of ['a','ally','b','off-line'])assert.equal(actor(result,id).currentHP,200);
 assert.equal(actor(result,'a').pokemon.learnedMoves[0].pp.remaining,9);
 assert.equal(result.turn.resources.actionAvailable,false);
}

for(const [moveId,dice,status] of [['blizzard','3d6','frozen'],['bolt-strike','5d4','paralyzed'],['blue-flare','5d4','burned']]){
 const state=create({a:{moves:[moveId],scores:{dex:14},position:at(-15)},b:{species:'ditto',position:at(20)}});
 const input={action:'attack',actorId:'a',targetId:'a',moveId,areaPoint:at(20)};
 const count=Number(dice.split('d')[0]);
 for(const [face,expected] of [[7,status],[8,undefined],[12,undefined]]){
  const result=command(state,input,{faces:[face,...Array(count).fill(2)]}).result.state;
  const target=actor(result,'b');
  assert.equal(target.nonvolatile?.kind,expected,moveId);
  assert.equal(target.currentHP,200-(face===12?count+1:count*2+2),moveId);
 }
}
console.log('Psywave: directional confusion without damage. Blizzard, Bolt Strike and Blue Flare: exact save-margin riders PASS');

{
 const state=create({a:{moves:['toxic'],scores:{con:18},position:at(-25)},b:{species:'squirtle',scores:{con:1},position:at(5)},initiative:[20,1]});
 const attack={action:'attack',actorId:'a',targetId:'a',moveId:'toxic',areaPoint:at(0)};
 const poisoned=command(state,attack,{faces:[1]}).result.state;
 assert.equal(actor(poisoned,'b').nonvolatile.poisonDamageMultiplier,2);
 const turn=command(command(poisoned,{action:'end-turn',actorId:'a'}).result.state,{action:'end-turn',actorId:'b'}).result.state;
 assert.equal(actor(turn,'b').currentHP,196,'Toxic doubles the ordinary level-one poison tick');
}
console.log('Toxic: failed CON save doubles the following poison tick PASS');
