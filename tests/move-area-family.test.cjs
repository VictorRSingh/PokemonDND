const assert=require('node:assert/strict');
const {create,command,summary,registry}=require('../scripts/move-sandbox.cjs');
const {compiledAreaMoves}=require('../src/engine/core/compiled-area-moves.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const {typeMultiplier}=require('../src/engine/core/resolution.ts');
const {PendingDice}=require('../src/engine/core/random.ts');
const scores={str:10,dex:10,con:10,int:10,wis:10,cha:10};
const p=(x,y)=>({x,y,elevation:0});
const actor=(s,id)=>s.combatants.find(c=>c.id===id);
const condition=(s,id,kind)=>kind==='next-attack-disadvantage'?!!actor(s,id).modifiers?.some(m=>m.kind===kind):actor(s,id).nonvolatile?.kind===kind||actor(s,id).volatile.some(m=>m.kind===kind);
const use=(s,id,faces)=>command(s,{action:'attack',actorId:'a',targetId:'a',moveId:id},{faces});
const saveAndCureAreas=Object.entries(compiledAreaMoves).filter(([,rule])=>!rule.charge&&!rule.sleepPool&&!rule.sport&&!rule.resetAll&&!rule.explosion&&!rule.requiresSleep&&rule.pointRange===undefined);
for(const [id,r] of saveAndCureAreas)for(const [i,level] of [1,5,10,17].entries()){
 const ailment={kind:'poisoned',appliedRound:1};
 const s=create({a:{level,moves:[{id,pp:3}],...(r.cure?{nonvolatile:ailment}:{})},b:{position:p(5,0),...(r.cure?{nonvolatile:ailment}:{})},extra:[{id:'c',side:0,spec:{position:p(0,5),...(r.cure?{nonvolatile:ailment}:{})}},{id:'d',side:1,spec:{position:p(40,40)}}],initiative:[20,1,2,3]});
 const n=r.dice?Number(r.dice[i].split('d')[0]):0;
 const before=JSON.stringify(s);
 if(!r.cure&&!r.sharedType&&!r.automatic)assert.throws(()=>use(s,id,[1]),PendingDice);
 const res=use(s,id,r.cure?[]:r.automatic?Array(n).fill(2):r.sharedType?[20,...Array(n).fill(2)]:[1,20,...Array(n).fill(2),...(r.rider==='flinch-duration'?[2]:[])]),after=res.result.state;
 assert.equal(JSON.stringify(s),before);assert.equal(summary(after).pokemon.a.pp[id],2);
 if(r.selfDestruct){assert.equal(actor(after,'a').currentHP,0);assert.notEqual(after.initiative[after.turn.slotIndex].combatantIds[0],'a');}else assert.equal(summary(after).turn.resources.actionAvailable,false,id);assert.equal(summary(after).pokemon.d.hp,200);
 if(r.cure){assert.equal(actor(after,'a').nonvolatile,undefined);assert.equal(actor(after,'c').nonvolatile,undefined);assert.equal(actor(after,'b').nonvolatile.kind,'poisoned');continue;}
 const stats=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,r.type);
 const base=r.fixed??(r.statusOnly?0:n*2+stats.damageBonus);
 assert.equal(summary(after).pokemon.b.hp,200-(r.sharedType?0:Math.floor(base*typeMultiplier(r.type,registry.getSpecies('squirtle')))),id);
 assert.equal(summary(after).pokemon.c.hp,200-(r.automatic?Math.floor(base*typeMultiplier(r.type,registry.getSpecies('exeggcute'))):r.half?Math.floor(Math.floor(base/2)*typeMultiplier(r.type,registry.getSpecies('exeggcute'))):0),id);
 assert.equal(summary(after).pokemon.a.hp,r.selfDestruct?0:200);
 if(r.status){assert(condition(after,'b',r.status),id);assert(!condition(after,'c',r.status),id);}
 if(!r.sharedType)assert.match(res.result.message,r.automatic?/Squirtle.*automatic hit/:/Squirtle.*failed/);
}
let s=create({a:{moves:['brutal-swing']},b:{hp:1},extra:[{id:'c',side:1,spec:{position:p(0,5),hp:1}}],initiative:[20,1,2]});
s=use(s,'brutal-swing',[1,1,2]).result.state;assert.equal(s.status,'completed');assert.equal(s.result.winner,'side-0');
s=create({a:{moves:['boomburst']},b:{position:p(15,0)},terrain:{'5,0':'wall','10,0':'wall','5,5':'wall','10,5':'wall','5,-5':'wall','10,-5':'wall'}});
const noHit=use(s,'boomburst',[]).result.state;assert.equal(summary(noHit).pokemon.b.hp,200);assert.match(JSON.stringify(summary(noHit)),/boomburst/);
console.log(saveAndCureAreas.length+' caster-centred area moves x four level bands: shared damage, independent saves, friendly fire, radius, wall cover, cures, atomic multi-faint and deterministic replay PASS');

// Petal Blizzard's original Gen I–VII wording says "Any creature" in a
// 30-foot circle centered on the user, without the explicit "including you"
// used by Uproar. The project area resolver excludes the caster unless a move
// opts in, so preserve that convention while the source wording is unresolved.
{
 const state=create({a:{moves:['petal-blizzard'],position:p(0,0)},b:{position:p(5,0),scores:{dex:1}},rules:{battlefield:'grid'}});
 const result=command(state,{action:'attack',actorId:'a',targetId:'a',moveId:'petal-blizzard'},{faces:[1,2,2]}).result.state;
 assert.equal(actor(result,'a').currentHP,200,'Petal Blizzard does not affect its caster under the current area convention');
 assert.equal(actor(result,'b').currentHP,192,'Petal Blizzard affects a creature in the centered circle');
 assert.equal(actor(result,'a').pokemon.learnedMoves.find(m=>m.moveId==='petal-blizzard').pp.remaining,9);
}
console.log('Petal Blizzard caster exclusion, in-area damage, PP and deterministic replay PASS');

// Independent save-margin boundary and AI choice: one failed save is not enough for a five-point rider.
for(const id of ['bug-buzz','discharge','relic-song','searing-shot','thunder']){
 const r=compiledAreaMoves[id],stats=getMoveStats(1,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,r.type);
 const s=create({a:{moves:[id]}});
 const species=registry.getSpecies('squirtle'),bonus=species.savingThrows.includes(r.ability)?2:0;
 const n=Number(r.dice[0].split('d')[0]);
 const at=(margin)=>use(s,id,[stats.saveDC-margin-bonus,...Array(n).fill(2)]).result.state;
 assert(condition(at(5),'b',r.status),id+' exact failure margin');
 assert(!condition(at(4),'b',r.status),id+' below failure margin');
}
const {decideEnemy}=require('../src/engine/core/combat-ai.ts');
const aiView=s=>({...s,rules:{...s.rules,activePokemonLimit:6}});
const ai=(s)=>decideEnemy(aiView(s),registry,'b',{}, {minX:-20,maxX:60,minY:-20,maxY:60},'normal');
let enemy=create({b:{moves:['boomburst']},extra:[{id:'c',side:0,spec:{position:p(5,5)}}],initiative:[1,20,2]});
assert.equal(ai(enemy).moveId,'boomburst');
enemy=create({b:{moves:['boomburst']},extra:[{id:'c',side:1,spec:{position:p(5,5)}},{id:'d',side:1,spec:{position:p(10,0)}}],initiative:[1,20,2,3]});
assert.notEqual(ai(enemy).moveId,'boomburst');
console.log('Area save failure margin boundaries and AI friendly-fire scoring PASS');

for (const [tier, level] of [1, 5, 10, 17].entries()) {
 const fieryDice = [2, 2, 4, 6][tier];
 const fire = create({a:{level, scores:{dex:16}, moves:['fiery-dance']},b:{species:'ditto'}});
 const fireDC = [13, 14, 15, 17][tier];
 for (const margin of [4, 5]) {
  const result = use(fire,'fiery-dance',[fireDC-margin,...Array(fieryDice).fill(3)]).result.state;
  assert.equal(summary(result).pokemon.b.hp,200-(3*fieryDice+(margin===5?6:3)));
 }
 const burned = {kind:'burned', appliedRound:1};
 const aria = create({a:{level,moves:['sparkling-aria'],nonvolatile:burned},b:{species:'ditto',nonvolatile:burned}});
 const ariaDice = [2, 2, 3, 4][tier];
 for (const save of [1, 20]) {
  const result = use(aria,'sparkling-aria',[save,...Array(ariaDice*2).fill(4)]).result.state;
  assert.equal(summary(result).pokemon.b.nonvolatile,null);
  assert.equal(summary(result).pokemon.a.nonvolatile,'burned');
 }
 const syncDice = [2, 3, 4, 7][tier];
 const sync = create({a:{level,moves:['synchronoise']},b:{species:'pidgey'},extra:[{id:'c',side:1,spec:{species:'bulbasaur',position:p(0,5)}}],initiative:[20,1,2]});
 const result = use(sync,'synchronoise',[1,...Array(syncDice).fill(2)]).result.state;
 assert.equal(summary(result).pokemon.b.hp,200);
 assert.equal(summary(result).pokemon.c.hp,200-2*(2*syncDice+[0,1,2,4][tier]));
 const drain = create({a:{level,hp:50,moves:['parabolic-charge']},b:{species:'ditto',maxHP:1,tempHP:2},
  extra:[{id:'c',side:1,spec:{species:'ditto',position:p(0,5)}},{id:'d',side:0,spec:{species:'ditto',position:p(5,5)}}],initiative:[20,1,2,3]});
 const drainDice = [1, 2, 5, 4][tier];
 const charge = use(drain,'parabolic-charge',[1,1,20,...Array(drainDice).fill(4)]).result.state;
 assert.equal(summary(charge).pokemon.a.hp,50+Math.min(level*5,Math.floor((3+drainDice*4)/2)));
 assert.deepEqual([summary(charge).pokemon.b.hp,summary(charge).pokemon.c.hp,summary(charge).pokemon.d.hp],[0,200-drainDice*4,200]);
}
console.log('Fiery Dance margin, Sparkling Aria burn cure, Synchronoise shared typing, and capped Parabolic Charge drain PASS');

{
 const shift=types=>[{kind:'type-shift',types,expiresRound:4}];
 const state=create({
  a:{moves:['synchronoise'],modifiers:shift(['water'])},
  b:{species:'bulbasaur',modifiers:shift(['water'])},
  extra:[{id:'c',side:1,spec:{species:'bulbasaur',position:p(0,5)}}],initiative:[20,1,2]
 });
 const result=use(state,'synchronoise',[1,2,2]).result.state;
 assert.equal(actor(result,'b').currentHP,196);
 assert.equal(actor(result,'c').currentHP,200);
}

for (const [level, count, sides] of [[1, 5, 8], [5, 7, 8], [10, 6, 12], [17, 11, 8]]) {
 const state=create({
  initiative:[20,1,2,3,4],
  a:{level,moves:['sing']},
  b:{hp:count-2,position:{x:30,y:0,elevation:0}},
  extra:[
   {id:'ally',side:0,spec:{hp:2,position:{x:0,y:5,elevation:0}}},
   {id:'leftover',side:1,spec:{hp:count-1,position:{x:10,y:0,elevation:0}}},
   {id:'outside',side:1,spec:{hp:1,position:{x:35,y:0,elevation:0}}}
  ]
 });
 const sing={action:'attack',actorId:'a',targetId:'a',moveId:'sing'};
 const {result,faces}=command(state,sing,{faces:Array(count).fill(1)});
 assert.equal(faces.length,count);
 const after=summary(result.state);
 for(const id of ['ally','b'])assert.deepEqual(after.pokemon[id].volatile,['asleep']);
 for(const id of ['a','leftover','outside'])assert.deepEqual(after.pokemon[id].volatile,[]);
 assert.equal(after.pokemon.a.pp.sing,9);
 assert.equal(after.turn.resources.actionAvailable,false);
 assert.equal(result.events.attackBreakdown,undefined);
 assert.throws(()=>command(state,sing,{faces:[sides+1]}));
}
console.log('Sing HP pool: four tiers, allies and enemies, exact depletion, range, PP and deterministic replay PASS');

const {sportEffectiveness}=require('../src/engine/core/defensive-effects.ts');
for(const [moveId,type,attack,species] of [
 ['mud-sport','electric','thunder-shock','squirtle'],
 ['water-sport','fire','ember','exeggcute']
]){
 const initial=create({
  a:{species,moves:[moveId]},
  b:{moves:[attack]},
  extra:[
   {id:'ally',side:0,spec:{position:p(0,5)}},
   {id:'distant',side:0,spec:{position:p(0,10)}}
  ],
  initiative:[20,19,2,3]
 });
 const cast=use(initial,moveId,[]).result.state;
 const affected=id=>actor(cast,id).modifiers?.some(effect=>effect.kind===moveId)??false;
 assert(affected('a')&&affected('ally'));
 assert(!affected('b')&&!affected('distant'));
 assert.equal(summary(cast).pokemon.a.pp[moveId],registry.getMove(moveId).pp.maximum-1);
 assert.equal(cast.turn.resources.actionAvailable,false);
 for(const [native,adjusted] of [[0,0],[0.5,0],[1,0.5],[2,1]]){
  assert.equal(sportEffectiveness(actor(cast,'a'),type,native),adjusted);
  assert.equal(sportEffectiveness(actor(cast,'b'),type,native),native);
  assert.equal(sportEffectiveness(actor(cast,'a'),'normal',native),native);
 }
 let enemyTurn=cast;
 while(enemyTurn.initiative[enemyTurn.turn.slotIndex].combatantIds[0]!=='b'){
  const actorId=enemyTurn.initiative[enemyTurn.turn.slotIndex].combatantIds[0];
  enemyTurn=command(enemyTurn,{action:'end-turn',actorId}).result.state;
 }
 const result=command(enemyTurn,{action:'attack',actorId:'b',targetId:'a',moveId:attack},{policy:'hit'}).result;
 assert.equal(result.events.attackBreakdown.damage.typeMultiplier,1);
 let state=cast;
 while(state.turn.round<11){
  const actorId=state.initiative[state.turn.slotIndex].combatantIds[0];
  state=command(state,{action:'end-turn',actorId}).result.state;
  assert.equal(actor(state,'ally').modifiers.some(effect=>effect.kind===moveId),state.turn.round<11);
 }
}
console.log('Mud Sport and Water Sport: cast-time allies, duration, all effectiveness transitions and replay PASS');
