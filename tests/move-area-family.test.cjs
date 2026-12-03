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
for(const [id,r] of Object.entries(compiledAreaMoves))for(const [i,level] of [1,5,10,17].entries()){
 const ailment={kind:'poisoned',appliedRound:1};
 const s=create({a:{level,moves:[{id,pp:3}],...(r.cure?{nonvolatile:ailment}:{})},b:{position:p(5,0),...(r.cure?{nonvolatile:ailment}:{})},extra:[{id:'c',side:0,spec:{position:p(0,5),...(r.cure?{nonvolatile:ailment}:{})}},{id:'d',side:1,spec:{position:p(40,40)}}],initiative:[20,1,2,3]});
 const n=r.dice?Number(r.dice[i].split('d')[0]):0;
 const before=JSON.stringify(s);
 if(!r.cure)assert.throws(()=>use(s,id,[1]),PendingDice);
 const res=use(s,id,r.cure?[]:[1,20,...Array(n).fill(2)]),after=res.result.state;
 assert.equal(JSON.stringify(s),before);assert.equal(summary(after).pokemon.a.pp[id],2);
 assert.equal(summary(after).turn.resources.actionAvailable,false);assert.equal(summary(after).pokemon.d.hp,200);
 if(r.cure){assert.equal(actor(after,'a').nonvolatile,undefined);assert.equal(actor(after,'c').nonvolatile,undefined);assert.equal(actor(after,'b').nonvolatile.kind,'poisoned');continue;}
 const stats=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,r.type);
 const base=r.fixed??(r.statusOnly?0:n*2+stats.damageBonus);
 assert.equal(summary(after).pokemon.b.hp,200-Math.floor(base*typeMultiplier(r.type,registry.getSpecies('squirtle'))),id);
 assert.equal(summary(after).pokemon.c.hp,200-(r.half?Math.floor(Math.floor(base/2)*typeMultiplier(r.type,registry.getSpecies('exeggcute'))):0),id);
 assert.equal(summary(after).pokemon.a.hp,200);
 if(r.status){assert(condition(after,'b',r.status),id);assert(!condition(after,'c',r.status),id);}
 assert.match(res.result.message,/Squirtle.*failed/);
}
let s=create({a:{moves:['brutal-swing']},b:{hp:1},extra:[{id:'c',side:1,spec:{position:p(0,5),hp:1}}],initiative:[20,1,2]});
s=use(s,'brutal-swing',[1,1,2]).result.state;assert.equal(s.status,'completed');assert.equal(s.result.winner,'side-0');
s=create({a:{moves:['boomburst']},b:{position:p(15,0)},terrain:{'5,0':'wall','10,0':'wall','5,5':'wall','10,5':'wall','5,-5':'wall','10,-5':'wall'}});
const noHit=use(s,'boomburst',[]).result.state;assert.equal(summary(noHit).pokemon.b.hp,200);assert.match(JSON.stringify(summary(noHit)),/boomburst/);
console.log('15 caster-centred area moves x four level bands: shared damage, independent saves, friendly fire, radius, wall cover, cures, atomic multi-faint and deterministic replay PASS');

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
