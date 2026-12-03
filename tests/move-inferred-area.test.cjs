const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {compiledAreaMoves}=require('../src/engine/core/compiled-area-moves.ts');
const {inferCone}=require('../scripts/infer-handbook-area.cjs');
const {typeMultiplier}=require('../src/engine/core/resolution.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const source=require('../public/data/move_list.json');

const at=(x,y=0)=>({x,y,elevation:0});
const actor=(s,id)=>s.combatants.find(p=>p.id===id);
const casterSpecies=registry.getSpecies('exeggcute');
const targetSpecies=registry.getSpecies('squirtle');
const inferred=Object.entries(compiledAreaMoves).filter(([,rule])=>rule.cone&&!rule.statusOnly&&!rule.rider&&!rule.automatic&&!rule.doubleStabFull); // Special riders have dedicated tests.
assert(inferred.length>=6);
const effect=(p,rule)=>rule.status==='prone'?p.modifiers?.some(m=>m.kind==='prone'):p.nonvolatile?.kind===rule.status;

for(const [id,rule] of inferred){
 const move=registry.getMove(id);
 const handbook=source.find(m=>m.name===move.name);
 const tiers=[handbook.description.match(/\d+d\d+/)[0],...handbook.higher_levels.match(/\d+d\d+/g)];
 assert.deepEqual(rule.dice,tiers);
 assert.equal(inferCone({...handbook,description:handbook.description+' The caster becomes confused.'}),undefined);
 assert.equal(inferCone({...handbook,duration:'1 minute, Concentration'}),undefined);
 for(const [tier,level] of [1,5,10,17].entries()){
  const state=create({
   a:{level,moves:[{id,pp:3}]},
   b:{position:at(Math.min(rule.radius,25)),maxHP:500},
   extra:[
    {id:'c',side:0,spec:{species:'squirtle',position:at(10,5),maxHP:500}},
    {id:'d',side:1,spec:{position:at(5,10)}},
    {id:'e',side:1,spec:{position:at(-5)}}
   ],
   initiative:[20,1,2,3,4]
  });
  const use={action:'attack',actorId:'a',targetId:'a',moveId:id,areaPoint:at(5)};
  const [count,sides]=tiers[tier].split('d').map(Number);
  const dice=Array(count).fill(sides);
  const stats=getMoveStats(level,actor(state,'a').abilityScores,move.movePower,casterSpecies.types,rule.type);
  const matchup=typeMultiplier(rule.type,targetSpecies);
  const full=count*sides+stats.damageBonus;
  const hit=command(state,use,{faces:[1,20,...dice]}).result.state;
  assert.equal(actor(hit,'b').currentHP,500-Math.floor(full*matchup));
  assert.equal(actor(hit,'c').currentHP,500-Math.floor(Math.floor(full/2)*matchup));
  assert.equal(actor(hit,'d').currentHP,200);
  assert.equal(actor(hit,'e').currentHP,200);
  assert.equal(actor(hit,'a').currentHP,200);
  assert.equal(actor(hit,'a').pokemon.learnedMoves[0].pp.remaining,2);
  assert.equal(hit.turn.resources.actionAvailable,false);
  if(rule.status){
   assert(effect(actor(hit,'b'),rule));
   assert(!effect(actor(hit,'c'),rule));
  }
  if(rule.margin){
   const saveBonus=targetSpecies.savingThrows.includes(rule.ability)?2:0;
   for(const margin of [rule.margin,rule.margin-1]){
    const result=command(state,use,{faces:[stats.saveDC-saveBonus-margin,20,...dice]}).result.state;
    assert.equal(effect(actor(result,'b'),rule),margin===rule.margin);
   }
  }
  const immuneSpecies=rule.status==='paralyzed'?'pikachu':rule.status==='burned'?'charmander':id==='acid'?'klink':undefined;
  if(immuneSpecies){
   const immune=create({a:{level,moves:[id]},b:{species:immuneSpecies}});
   const result=command(immune,use,{faces:[1,...dice]}).result.state;
   if(rule.status)assert(!effect(actor(result,'b'),rule));
   if(id==='acid')assert.equal(actor(result,'b').currentHP,200);
  }
 }
}
assert.equal(inferCone(source.find(m=>m.name==='Eruption')),undefined);
assert.equal(inferCone(source.find(m=>m.name==='Tri Attack')),undefined);
console.log(`${inferred.length} automatically compiled cones: four tiers, saves, margin, immunity, targeting, PP and replay PASS`);
