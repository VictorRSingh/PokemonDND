const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(module,file)=>module._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
const {createGameDataRegistry}=require('../src/engine/data/registry.ts');
const {eligibleStoryStarters}=require('../src/engine/core/story-starters.ts');
const {createEncounter,registerCombatant,startEncounter}=require('../src/engine/core/encounter.ts');
const {createRulesetSnapshot}=require('../src/engine/core/rules.ts');
const {useBattleMove,supportedBattleMoves,battleMoveRange}=require('../src/engine/core/battle.ts');
const {createV2Encounter}=require('../src/engine/core/v2/snapshot.ts');
const {applyV2Combat}=require('../src/engine/core/v2/combat.ts');
const {typeMultiplier}=require('../src/engine/core/resolution.ts');
const {getMoveStats}=require('../src/engine/core/move-power.ts');
const {effectivePokemonTypes}=require('../src/engine/core/effective-types.ts');
const {effectiveAbilityId}=require('../src/engine/core/effective-abilities.ts');
const {passiveStatusImmune}=require('../src/engine/core/ability-effects.ts');
const {moveEffectiveness}=require('../src/engine/core/immunity-effects.ts');
const registry=createGameDataRegistry(...['pokemon_master_list','move_list','nature_list'].map(n=>require('../public/data/'+n+'.json')));
const supported=new Set(supportedBattleMoves());
for(const id of supported)assert(registry.getMove(id),'unknown executable move '+id);
const attacks=[
 ['thunder-shock','electric',20,['1d6','1d12','2d8','4d6']],['gust','flying',40,['1d6','1d12','2d8','4d6']],['fairy-wind','fairy',30,['1d6','1d12','2d8','4d6']],
 ['bite','dark',5,['1d10','2d8','5d4','4d8'],'flinched',19],['astonish','ghost',20,['1d6','1d10','2d8','5d4'],'flinched',15],['poison-sting','poison',5,['1d4','1d6','1d8','2d6'],'poisoned',18],['confusion','psychic',50,['1d8','2d6','4d4','3d10'],'confused',15],['powder-snow','ice',40,['1d6','1d12','2d8','4d6'],'frozen',18],['lick','ghost',5,['1d6','1d10','2d8','5d4'],'paralyzed',18],['low-kick','fighting',5,['1d8','1d10','2d8','5d4'],'flinched',19],['spark','electric',5,['1d10','2d8','5d4','4d8'],'paralyzed',18]
];
const scores={str:10,dex:10,con:10,int:10,wis:10,cha:10};
function fixture(move,level=1,target='squirtle'){
 let s=createEncounter('coverage','wild',createRulesetSnapshot('casual',{rollMode:'manual',abilities:false,trackPP:true}),42);
 for(const [id,speciesId,moveId] of [['a','exeggcute',move],['b',target,'tackle']]){
 const species=registry.getSpecies(speciesId),p={id,speciesId,level,xp:0,abilityScores:scores,armorClass:10,maximumHP:200,currentHP:200,learnedMoves:[{moveId,pp:{kind:'limited',remaining:3}}]};
 s=registerCombatant(s,{...p,kind:'pokemon',sideId:id,name:species.name,speed:species.speed,temporaryHP:0,deployment:'active',volatile:[],pokemon:p},s.version);
 }
 return startEncounter(s,s.version,{a:20,b:1}).state;
}
const target=s=>s.combatants.find(c=>c.id==='b'),actor=s=>s.combatants.find(c=>c.id==='a'),has=(p,status)=>p.nonvolatile?.kind===status||p.volatile.some(x=>x.kind===status);
for(const [moveId,types,saveAbility] of [['soak',['water'],'con'],['forests-curse',['grass'],'con'],['trick-or-treat',['ghost'],'cha']])for(const level of [1,5,10,17]){
 const initial=fixture(moveId,level,'pikachu'),before=JSON.stringify(initial);
 assert.equal(battleMoveRange(registry,actor(initial),moveId),moveId==='soak'?50:30);
 const applied=useBattleMove(initial,initial.version,registry,{actorId:'a',targetId:'b',moveId,manualAttack:[1]});
 assert.equal(applied.save.ability,saveAbility);assert.equal(applied.save.success,false);
 const changed=target(applied.state),species=registry.getSpecies(changed.pokemon.speciesId);
 assert.deepEqual(effectivePokemonTypes(changed,species.types),types);
 assert.equal(JSON.stringify(initial),before);
 const electric=moveEffectiveness(applied.state,actor(applied.state),changed,'electric',species,registry);
 assert.equal(electric,types[0]==='water'?2:types[0]==='grass'?0.5:1);
 const resisted=useBattleMove(initial,initial.version,registry,{actorId:'a',targetId:'b',moveId,manualAttack:[20]});
 assert.equal(resisted.save.success,true);assert.deepEqual(effectivePokemonTypes(target(resisted.state),species.types),species.types);
}
{
 const initial=fixture('reflect-type',5,'pikachu'),result=useBattleMove(initial,initial.version,registry,{actorId:'a',targetId:'b',moveId:'reflect-type',manualAttack:[]});
 assert.equal(battleMoveRange(registry,actor(initial),'reflect-type'),40);
 assert.deepEqual(effectivePokemonTypes(actor(result.state),registry.getSpecies('exeggcute').types),['electric']);
 assert.equal(result.state.combatants.find(c=>c.id==='a').modifiers.find(m=>m.kind==='reflect-type').expiresRound,initial.turn.round+10);
 const shifted={...result.state,turn:{...result.state.turn,resources:{actionAvailable:true,bonusActionAvailable:true}},combatants:result.state.combatants.map(c=>c.id==='a'?{...c,pokemon:{...c.pokemon,learnedMoves:[{moveId:'thunder-shock',pp:{kind:'limited',remaining:3}}]}}:c)};
 const stab=useBattleMove(shifted,shifted.version,registry,{actorId:'a',targetId:'b',moveId:'thunder-shock',manualAttack:[10],manualDamage:[[1]]});assert.equal(stab.damage.rolls[0].expression.modifier,1);
}
{
 const p=fixture('tackle').combatants[0];assert.equal(effectiveAbilityId(p),undefined);
 const native={...p,pokemon:{...p.pokemon,abilityId:'blaze'}};assert.equal(effectiveAbilityId(native),'blaze');
 assert.equal(effectiveAbilityId({...native,modifiers:[{kind:'ability-shift',abilityId:'torrent',expiresRound:9}]}),'torrent');
 assert.equal(effectiveAbilityId({...native,modifiers:[{kind:'ability-suppression',expiresRound:9}]}),undefined);
}
for(const level of [1,5,10,17]){
 const initial=fixture('worry-seed',level,'pikachu'),withAbility={...initial,rules:{...initial.rules,abilities:true},combatants:initial.combatants.map(c=>c.id==='b'?{...c,pokemon:{...c.pokemon,abilityId:'static'}}:c)};
 assert.equal(battleMoveRange(registry,actor(initial),'worry-seed'),30);
 const applied=useBattleMove(withAbility,withAbility.version,registry,{actorId:'a',targetId:'b',moveId:'worry-seed',manualAttack:[1]}),recipient=target(applied.state);
 assert.equal(applied.save.ability,'con');assert.equal(effectiveAbilityId(recipient),'insomnia');assert(passiveStatusImmune(applied.state,recipient,'asleep',registry));
 const resisted=useBattleMove(withAbility,withAbility.version,registry,{actorId:'a',targetId:'b',moveId:'worry-seed',manualAttack:[20]});assert.equal(effectiveAbilityId(target(resisted.state)),'static');
}
for(const [id,type,range,dice,status,threshold] of attacks){
 for(const [i,level] of [1,5,10,17].entries()){
 const s=fixture(id,level),before=JSON.stringify(s);assert.equal(battleMoveRange(registry,actor(s),id),range);
 const [count,sides]=dice[i].split('d').map(Number),faces=Array(count*2).fill(sides);
 const result=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[20],manualDamage:[faces]});
 assert.equal(result.attack.critical,true);assert.equal(result.damage.rolls[0].expression.sides,sides);assert.equal(result.damage.rolls[0].rolls.length,count*2);
 const bonus=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,type).damageBonus;
 assert.equal(result.amount,Math.floor((count*2*sides+bonus)*typeMultiplier(type,registry.getSpecies('squirtle'))));
 assert.equal(target(result.state).currentHP,200-result.amount);assert.equal(actor(result.state).pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(result.state.turn.resources.actionAvailable,false);assert.equal(JSON.stringify(s),before);
 if(status){assert(has(target(result.state),status),id+' critical status');
 const low=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[threshold-1],manualDamage:[Array(count).fill(1)]});assert(!has(target(low.state),status));
 const high=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[threshold],manualDamage:[Array(count).fill(1)]});assert(has(target(high.state),status));}
 }
 const s=fixture(id);const miss=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[1]});assert.equal(miss.amount,0);assert.equal(actor(miss.state).pokemon.learnedMoves[0].pp.remaining,2);
}
for(const [id,ability,status,range] of [['hypnosis','wis','asleep',30],['thunder-wave','con','paralyzed',60],['supersonic','wis','confused',40]]){
 const s=fixture(id);assert.equal(battleMoveRange(registry,actor(s),id),range);
 const cast=face=>useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[face]});
 const fail=cast(1),pass=cast(20);assert.equal(fail.save.ability,ability);assert.equal(fail.save.success,false);assert(has(target(fail.state),status));assert.equal(pass.save.success,true);assert(!has(target(pass.state),status));assert.equal(target(fail.state).currentHP,200);assert.equal(actor(fail.state).pokemon.learnedMoves[0].pp.remaining,2);
}
const blocked=fixture('thunder-wave',1,'pikachu');assert(!has(target(useBattleMove(blocked,blocked.version,registry,{actorId:'a',targetId:'b',moveId:'thunder-wave',manualAttack:[1]}).state),'paralyzed'));
const terrain=fixture('hypnosis');const electric={...terrain,rules:{...terrain.rules,terrain:true},environment:{terrain:{kind:'electric',expiresRound:10}}};
// Environment regression is covered by the existing engine environment suite.
// Real V2 combat and physical dice replay for the starter which exposed this issue.
const row={id:'egg',trainerId:'owner',trainerName:'Trainer',memberId:'member',name:'Exeggcute',number:102,data:{level:1,current_level:null,hit_points:19,current_hit_points:null,armor_class:14,stats:Object.fromEntries(Object.keys(scores).map(k=>[k,{value:10}])),selected_moves:['Barrage','Hypnosis','Uproar']}};
const ctx={registry,roster:[row]};
let v=createV2Encounter('campaign','encounter','wild',42,createRulesetSnapshot('classic',{rollMode:'manual',abilities:false}));
const apply=(state,command,faces=[])=>applyV2Combat(state,state.version,command,ctx,faces);
v=apply(v,{action:'register',side:0,selection:{kind:'roster',pokemonId:'egg'}}).result.state;
v=apply(v,{action:'register',side:1,selection:{kind:'species',speciesId:'squirtle'}}).result.state;
v=apply(v,{action:'start'},[20,1]).result.state;
assert.equal(v.initiative[v.turn.slotIndex].id,'egg');
const opponent=v.combatants.find(p=>p.sideId==='side-1'),command={action:'attack',actorId:'egg',targetId:opponent.id,moveId:'hypnosis'};
const original=JSON.stringify(v);
assert.throws(()=>apply(v,command),require('../src/engine/core/random.ts').PendingDice);
const resolved=apply(v,command,[1]);assert.equal(JSON.stringify(v),original);
assert.equal(resolved.rolls.length,1);assert.equal(resolved.rolls[0].roller,'Squirtle');assert(resolved.rolls[0].label.includes('WIS saving throw'));
assert(has(resolved.result.state.combatants.find(p=>p.id===opponent.id),'asleep'));
assert.equal(resolved.result.state.combatants.find(p=>p.id==='egg').pokemon.learnedMoves.find(m=>m.moveId==='hypnosis').pp.remaining,9);
assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(original),command,[1]))),JSON.parse(JSON.stringify(resolved)));
console.log('Exeggcute V2 Hypnosis, physical roll request and replay PASS');
const {multiHitMoves}=require('../src/engine/core/multi-hit.ts');
const {PendingDice}=require('../src/engine/core/random.ts');
const patch=(s,id,patch)=>({...s,combatants:s.combatants.map(c=>c.id===id?{...c,...patch}:c)});
const use=(s,id,faces)=>useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualSequence:faces});
const fresh=(id,level=1)=>patch(fixture(id,level),'b',{maximumHP:1000,currentHP:1000});
for(const [id,h] of Object.entries(multiHitMoves)){
 for(const [i,level] of [1,5,10,17].entries()){
  const s=fresh(id,level),[count,sides]=h.dice[i].split('d').map(Number),raw=Array(count).fill(sides),critical=Array(count*2).fill(sides);
  const faces=h.multi.kind==='barrage'?[20,4,...Array.from({length:4},()=>critical).flat()]:h.multi.kind==='chain'?[20,...critical,3,...raw,4,...raw,3,...raw,4,...raw]:Array.from({length:h.multi.count},(_,j)=>[j===0?20:19,...(j===0?critical:raw)]).flat();
  const before=JSON.stringify(s),result=use(s,id,faces),m=result.multiHit;
  assert(m,id);assert.equal(m.strikes.length,h.multi.kind==='barrage'?4:h.multi.kind==='chain'?5:h.multi.count,id);
  assert.equal(result.state.version,s.version+1);assert.equal(actor(result.state).pokemon.learnedMoves[0].pp.remaining,2);
  assert.equal(result.state.turn.resources.actionAvailable,false);assert.equal(result.state.turn.resources.bonusActionAvailable,true);
  const stats=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,h.type);
  for(const [j,hit] of m.strikes.entries()){
   assert(hit.attack.hit);assert.equal(hit.automatic,j>0&&h.multi.kind!=='fixed');assert.equal(hit.critical,j===0||h.multi.kind==='barrage');
   assert.equal(hit.damage.rolls[0].expression.sides,sides);
   assert.equal(hit.damage.rolls[0].rolls.length,count*(hit.critical?2:1));
   assert.equal(hit.damage.rolls[0].expression.modifier,(j===0?stats.stab:0)+(h.multi.moveBonus&&(j===0||h.multi.kind==='fixed')?stats.modifier:0));
   assert.equal(hit.amount,Math.floor((hit.damage.rolls[0].total)*typeMultiplier(h.type,registry.getSpecies('squirtle'))));
  }
  assert.equal(result.amount,m.strikes.reduce((a,x)=>a+x.amount,0));assert.equal(target(result.state).currentHP,1000-result.amount);
  assert.equal(JSON.stringify(s),before);
  assert.deepEqual(JSON.parse(JSON.stringify(use(JSON.parse(before),id,faces))),JSON.parse(JSON.stringify(result)));
  assert.throws(()=>use(s,id,faces.slice(0,-1)),PendingDice);
  assert.throws(()=>use(s,id,[...faces,1]),/Unused dice/);
 }
}
let s=fresh('barrage');let hit=use(s,'barrage',[19,3,2,3,4]);assert.equal(hit.amount,9);assert.deepEqual(hit.multiHit.controlRolls,[{kind:'count',value:3,beforeStrike:1}]);
assert.equal(use(s,'barrage',[1]).multiHit.strikes.length,1);assert.equal(use(s,'barrage',[1]).amount,0);
s=fresh('bubble');hit=use(s,'bubble',[1,19,4,20,2,3]);assert.deepEqual(hit.multiHit.strikes.map(x=>[x.attack.hit,x.critical]),[[false,false],[true,false],[true,true]]);assert.equal(hit.amount,4);
{
 const baseline=registry.getMove('bubble'),spec=multiHitMoves.bubble;
 assert.equal(battleMoveRange(registry,actor(fresh('bubble')),'bubble'),60);
 assert.equal(baseline.typing.type,'water');assert.equal(spec.range,60);assert.equal(spec.type,'water');
 assert.deepEqual(spec.multi,{kind:'fixed',count:3,moveBonus:false,stopOnMiss:false});
 for(const [i,level] of [1,5,10,17].entries()){
  const dice=['1d4','1d8','2d6','3d6'][i], [count,sides]=dice.split('d').map(Number),state=fresh('bubble',level);
  assert.equal(spec.dice[i],dice,'Bubble level '+level+' damage tier');
  const faces=Array.from({length:3},()=>[10,...Array(count).fill(1)]).flat();
  const result=use(state,'bubble',faces),strikes=result.multiHit.strikes;
  assert.equal(strikes.length,3,'three independent Bubble attacks');
  assert.deepEqual(strikes.map(x=>[x.automatic,x.attack.hit,x.critical]),[[false,true,false],[false,true,false],[false,true,false]]);
  assert.deepEqual(strikes.map(x=>x.damage.rolls[0].expression.sides),Array(3).fill(sides));
  assert.deepEqual(strikes.map(x=>x.damage.rolls[0].rolls.length),Array(3).fill(count));
  assert.deepEqual(JSON.parse(JSON.stringify(use(JSON.parse(JSON.stringify(state)),'bubble',faces))),JSON.parse(JSON.stringify(result)));
 }
}
s=fresh('triple-kick');hit=use(s,'triple-kick',[19,4,1]);assert.equal(hit.multiHit.strikes.length,2);
s=fresh('fury-swipes');hit=use(s,'fury-swipes',[19,4,2]);assert.equal(hit.multiHit.strikes.length,1);assert.equal(hit.multiHit.controlRolls[0].value,2);
s=patch(fresh('barrage'),'b',{currentHP:1});hit=use(s,'barrage',[19,4,4]);assert.equal(hit.multiHit.strikes.length,1);assert.equal(hit.state.status,'completed');assert.equal(hit.multiHit.strikes[0].hpLost,1);
s=patch(fresh('barrage'),'a',{abilityScores:{...scores,str:18,dex:18}});hit=use(s,'barrage',[19,2,3,4]);assert.equal(hit.amount,7,'No MOVE bonus in Barrage');
s=patch(fresh('double-kick'),'a',{abilityScores:{...scores,str:18,dex:18}});hit=use(s,'double-kick',[19,3,19,4]);assert.equal(hit.amount,15,'MOVE applies on both separate attacks');
s=patch(fresh('fury-swipes'),'a',{abilityScores:{...scores,str:18,dex:18}});hit=use(s,'fury-swipes',[19,3,4,4,2]);assert.equal(hit.amount,11,'MOVE only on initial combo hit');
s=patch(fresh('bullet-seed'),'a',{abilityScores:{...scores,dex:18}});hit=use(s,'bullet-seed',[19,3,4,4,2]);assert.equal(hit.multiHit.strikes[0].damage.rolls[0].expression.modifier,4+getMoveStats(1,scores,['dex'],['grass'],'grass').stab);assert.equal(hit.multiHit.strikes[1].damage.rolls[0].expression.modifier,0);
s=patch(fresh('barrage'),'b',{temporaryHP:2});hit=use(s,'barrage',[19,2,3,4]);assert.equal(hit.multiHit.strikes[0].temporaryHpLost,2);assert.equal(target(hit.state).currentHP,995);
s=patch(fresh('barrage'),'a',{pokemon:{...actor(fresh('barrage')).pokemon,learnedMoves:[{moveId:'barrage',pp:{kind:'limited',remaining:0}}]}});assert.throws(()=>use(s,'barrage',[1]),/No PP/);
s=fresh('double-iron-bash');hit=use(s,'double-iron-bash',[19,4,1]);assert(has(target(hit.state),'flinched'));
const barrageCommand={...command,moveId:'barrage'};
const barrageFaces=[19,3,2,3,4];
const multiResult=apply(v,barrageCommand,barrageFaces);
assert.equal(multiResult.result.events.attackBreakdown.multiHit.total,9);
assert.equal(multiResult.result.events.attackBreakdown.multiHit.strikes.length,3);
assert.equal(multiResult.result.events.attackBreakdown.multiHit.strikes[1].automaticHit,true);
assert.equal(multiResult.result.events.attackBreakdown.multiHit.strikes[0].automaticHit,undefined);
assert.equal(multiResult.result.events.attackBreakdown.hpLost,9);
assert.equal(multiResult.result.state.combatants.find(p=>p.id==='egg').pokemon.learnedMoves.find(m=>m.moveId==='barrage').pp.remaining,9);
assert.deepEqual(multiResult.rolls.map(x=>x.max),[20,4,4,4,4]);
assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(original),barrageCommand,barrageFaces))),JSON.parse(JSON.stringify(multiResult)));
// Additional digital/hybrid, effect and legality checks.
const digital={...v,rules:{...v.rules,rollMode:'digital'}};
assert.deepEqual(apply(digital,barrageCommand),apply(digital,barrageCommand));
const hybrid={...v,hybridDice:true};
assert.deepEqual(apply(hybrid,barrageCommand,[19,3,null,null,null]),apply(hybrid,barrageCommand,[19,3,null,null,null]));
const immune=patch(fresh('barrage'),'b',{pokemon:{...target(fresh('barrage')).pokemon,speciesId:'gastly'}});
assert.equal(use(immune,'barrage',[19,2,3,4]).amount,0);
const far=patch(patch({...fresh('barrage'),rules:{...fresh('barrage').rules,battlefield:'grid'}},'a',{position:{x:0,y:0,elevation:0}}),'b',{position:{x:35,y:0,elevation:0}});
assert.throws(()=>use(far,'barrage',[19,1,4]),/out of range/);
const misses=patch(fresh('double-iron-bash'),'b',{armorClass:100});
assert(has(target(use(misses,'double-iron-bash',[16,1]).state),'flinched'));
console.log('M2 multi-hit: 20 moves x 4 level bands, control rolls, PP, knockouts, STAB once, damage bonuses, physical replay PASS');
const {supportMoves,battleMoveTargetEligible}=require('../src/engine/core/support-moves.ts');
const {advanceBattleTurn}=require('../src/engine/core/battle.ts');
const {prototypeAction}=require('../src/engine/core/prototype.ts');
for(const [id,h] of Object.entries(supportMoves)){
 for(const [i,level] of [1,5,10,17].entries()){
  if(!h.heal||id==='swallow')continue;
  const s=patch(patch(fixture(id,level),'a',{currentHP:10,abilityScores:{str:14,dex:14,con:14,int:14,wis:14,cha:14}}),'b',{currentHP:10,sideId:'a'});
  const recipient=h.target==='other'?'b':'a';
  const [count,sides]=h.heal[i].split('d').map(Number),faces=Array(count).fill(sides);
  const before=JSON.stringify(s);
  const result=useBattleMove(s,s.version,registry,{actorId:'a',targetId:recipient,moveId:id,manualSequence:faces});
  assert.equal(result.state.combatants.find(p=>p.id===recipient).currentHP,10+count*sides+2,id);
  assert.equal(actor(result.state).pokemon.learnedMoves[0].pp.remaining,2);
  assert.equal(result.state.turn.resources.actionAvailable,false);assert.equal(result.state.version,s.version+1);
  assert.equal(JSON.stringify(s),before);assert.match(result.supportMessage,/restored/);
  assert.throws(()=>useBattleMove(s,s.version,registry,{actorId:'a',targetId:recipient,moveId:id,manualSequence:faces.slice(1)}),PendingDice);
  const nearlyFull=patch(s,recipient,{currentHP:199});
  assert.equal(useBattleMove(nearlyFull,nearlyFull.version,registry,{actorId:'a',targetId:recipient,moveId:id,manualSequence:faces}).state.combatants.find(p=>p.id===recipient).currentHP,200);
 }
}
for(const [id,type,range,dice] of [
 ['absorb','grass',5,['1d4','2d4','1d12','4d4']],['mega-drain','grass',50,['1d6','1d12','2d8','4d6']],['giga-drain','grass',50,['2d6','2d8','2d12','6d6']],
 ['leech-life','bug',5,['2d6','2d8','4d6','6d6']],['drain-punch','fighting',5,['1d12','2d8','2d12','6d6']],['horn-leech','grass',5,['1d12','2d8','2d12','6d6']],['draining-kiss','fairy',5,['1d8','2d6','4d4','3d10']]
]){
 for(const [i,level] of [1,5,10,17].entries()){
 const s=patch(fixture(id,level),'a',{currentHP:10}),[count,sides]=dice[i].split('d').map(Number);
 const result=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[20],manualDamage:[Array(count*2).fill(sides)]});
 const bonus=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,type).damageBonus;
 assert.equal(result.amount,Math.floor((count*2*sides+bonus)*typeMultiplier(type,registry.getSpecies('squirtle'))));
 assert.equal(actor(result.state).currentHP,Math.min(200,10+Math.floor(result.amount/2)));
 assert.equal(actor(result.state).pokemon.learnedMoves[0].pp.remaining,2);
 const miss=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[1]});
 assert.equal(actor(miss.state).currentHP,10);
 }
}
let healing=fixture('heal-pulse');assert(!battleMoveTargetEligible(actor(healing),actor(healing),'heal-pulse'));
assert.throws(()=>useBattleMove(healing,healing.version,registry,{actorId:'a',targetId:'a',moveId:'heal-pulse',manualSequence:[1,1,1,1]}),/Invalid move target/);
assert.throws(()=>useBattleMove(healing,healing.version,registry,{actorId:'a',targetId:'b',moveId:'synthesis'}),/Invalid move target/);
let ally=fixture('milk-drink');assert(!battleMoveTargetEligible(actor(ally),target(ally),'milk-drink'));
const cast=(s,id,who='a',faces)=>useBattleMove(s,s.version,registry,{actorId:'a',targetId:who,moveId:id,...(faces?{manualAttack:faces}:{})});
for(const id of ['howl','focus-energy']){
 let s=fixture(id);s=patch(s,'a',{modifiers:Array.from({length:4},()=>({kind:id,expiresRound:10}))});
 const r=cast(s,id);assert.equal(actor(r.state).modifiers.length,5);
 const next={...r.state,turn:{...r.state.turn,resources:{actionAvailable:true,bonusActionAvailable:true}}};
 assert.equal(actor(cast(next,id).state).modifiers.length,5);
 assert.equal(actor(r.state).modifiers[4].expiresRound,11);
}
let boosted=patch(fixture('tackle'),'a',{modifiers:[{kind:'howl',expiresRound:11},{kind:'focus-energy',expiresRound:11}]});
let r=useBattleMove(boosted,boosted.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[19],manualDamage:[[2,3]]});
assert.equal(r.attack.critical,true);assert.equal(r.attack.roll.modifier,3);
let sand=fixture('sand-attack');r=cast(sand,'sand-attack','b',[1]);assert.equal(r.save.ability,'con');assert.equal(target(r.state).modifiers[0].expiresRound,Number.MAX_SAFE_INTEGER);
assert.equal(target(cast(sand,'sand-attack','b',[20]).state).modifiers.length,0);
for(const [i,level] of [1,5,10,17].entries()){
 let charm=fixture('charm',level);r=cast(charm,'charm','b',[1]);assert.equal(target(r.state).modifiers[0].amount,i+2);assert.equal(target(r.state).modifiers[0].sourceId,'a');
}
let penalized=patch(fixture('tackle'),'a',{modifiers:[{kind:'charm',sourceId:'b',amount:3,expiresRound:11},{kind:'charm',sourceId:'other',amount:5,expiresRound:11},{kind:'sand-attack',expiresRound:Number.MAX_SAFE_INTEGER}]});
r=useBattleMove(penalized,penalized.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[19],manualDamage:[[3]]});
assert.equal(r.attack.roll.modifier,-2);
const refresh=patch(fixture('refresh'),'a',{nonvolatile:{kind:'burned',sourceId:'b',appliedRound:1}});
assert.equal(actor(cast(refresh,'refresh').state).nonvolatile,undefined);
const frozen=patch(fixture('refresh'),'a',{nonvolatile:{kind:'frozen',sourceId:'b',appliedRound:1}});
assert.throws(()=>cast(frozen,'refresh'),/Incapacitated/);
const purify=patch(patch(fixture('purify'),'a',{currentHP:10}),'b',{nonvolatile:{kind:'burned',sourceId:'a',appliedRound:1}});
r=cast(purify,'purify','b');assert.equal(target(r.state).nonvolatile,undefined);assert.equal(actor(r.state).currentHP,12);
const fear=fixture('scary-face');assert(has(target(cast(fear,'scary-face','b',[1]).state),'paralyzed'));
let expiry=patch(fixture('tackle'),'a',{modifiers:[{kind:'howl',expiresRound:2},{kind:'sand-attack',expiresRound:Number.MAX_SAFE_INTEGER}]});
expiry=advanceBattleTurn(expiry,expiry.version,'a',{},registry);expiry=advanceBattleTurn(expiry,expiry.version,'b',{},registry);
assert.deepEqual(actor(expiry).modifiers.map(x=>x.kind),['sand-attack']);
console.log('M3A support moves: healing & drain level bands, target validation, PP/action, critical range, modifier stacking/expiry, cures PASS');
const {defensiveMoves,effectiveAC,effectiveSpeed,damageAfterDefense,moveResourceAvailable}=require('../src/engine/core/defensive-effects.ts');
const {applyDamage}=require('../src/engine/core/battle.ts');
const {tacticalAction}=require('../src/engine/core/tactical-prototype.ts');
for(const [i,level] of [1,5,10,17].entries()){
 const s=patch(fixture('harden',level),'a',{abilityScores:{...scores,con:14}});
 const sides=[4,6,10,12][i],before=JSON.stringify(s),r=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'a',moveId:'harden',manualSequence:[sides]});
 assert.equal(r.state.turn.resources.actionAvailable,true);assert.equal(r.state.turn.resources.bonusActionAvailable,false);
 assert.equal(actor(r.state).pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(actor(r.state).modifiers.find(m=>m.kind==='harden').amount,sides+2);
 assert.equal(applyDamage(actor(r.state),sides+5).currentHP,197);
 assert.equal(applyDamage(actor(r.state),1).currentHP,200);
 assert.equal(JSON.stringify(s),before);
 assert.throws(()=>useBattleMove(r.state,r.state.version,registry,{actorId:'a',targetId:'a',moveId:'harden',manualSequence:[1]}),/Resource already spent/);
 const opp=advanceBattleTurn(r.state,r.state.version,'a',{},registry);
 assert( actor(opp).modifiers.some(m=>m.kind==='harden'));
 const own=advanceBattleTurn(opp,opp.version,'b',{},registry);
 assert(!actor(own).modifiers.some(m=>m.kind==='harden'));
}
for(const id of ['defense-curl','iron-defense','autotomize','rock-polish']){
 const s=fixture(id),r=cast(s,id),p=actor(r.state),rule=defensiveMoves[id];
 assert.equal(effectiveAC(p),actor(s).armorClass+rule.ac);
 assert.equal(effectiveSpeed(p),effectiveSpeed(actor(s))+rule.speed);
 assert.equal(r.state.turn.movementRemaining.a,s.turn.movementRemaining.a+rule.speed);
 assert.equal(r.state.turn.resources.actionAvailable,false);assert.equal(r.state.turn.resources.bonusActionAvailable,true);
 assert.equal(p.pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(p.modifiers[0].expiresRound,1+rule.rounds);
 assert.equal(JSON.stringify(p.speed),JSON.stringify(actor(s).speed));
}
const curl=actor(cast(fixture('defense-curl'),'defense-curl').state);
assert.equal(damageAfterDefense(curl,11,'normal'),5);
assert.equal(damageAfterDefense(curl,11,'fire'),11);
assert.equal(damageAfterDefense(curl,5,'normal',0.5),5);
const iron=actor(cast(fixture('iron-defense'),'iron-defense').state);
assert.equal(damageAfterDefense(iron,11,'normal'),5);
assert.equal(damageAfterDefense(iron,22,'fire',2),11);
assert.equal(damageAfterDefense(iron,5,'fire',0.5),0);
assert.equal(damageAfterDefense(iron,0,'normal',0),0);
assert.equal(applyDamage(iron,11).currentHP,195);
const temp={...iron,temporaryHP:3};
assert.equal(applyDamage(temp,10).temporaryHP,0);assert.equal(applyDamage(temp,10).currentHP,198);
let defended=patch(fixture('tackle'),'b',{modifiers:[{kind:'defense-curl',expiresRound:2,expiresOnTurn:true}]});
let defenseHit=useBattleMove(defended,defended.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[19],manualDamage:[[5]]});
assert.equal(defenseHit.attack.ac,14);assert.equal(defenseHit.amount,2);assert.equal(defenseHit.defenseReduction,3);assert.equal(target(defenseHit.state).currentHP,198);
defended=patch(fixture('tackle'),'b',{modifiers:[{kind:'iron-defense',expiresRound:2,expiresOnTurn:true}]});
defenseHit=useBattleMove(defended,defended.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[20],manualDamage:[[5,5]]});
assert.equal(defenseHit.attack.ac,16);assert.equal(defenseHit.amount,5);
let speedy=fixture('autotomize');
speedy=patch(speedy,'a',{modifiers:Array.from({length:2},()=>({kind:'autotomize',expiresRound:11,expiresOnTurn:true}))});
let sr=cast(speedy,'autotomize');assert.equal(effectiveSpeed(actor(sr.state)),effectiveSpeed(actor(speedy))+10);
let refreshed={...sr.state,turn:{...sr.state.turn,resources:{actionAvailable:true,bonusActionAvailable:true}}};
assert.equal(effectiveSpeed(actor(cast(refreshed,'autotomize').state)),effectiveSpeed(actor(sr.state)));
let rock=cast(fixture('rock-polish'),'rock-polish').state;
for(let i=0;i<3;i++){rock=advanceBattleTurn(rock,rock.version,'a',{},registry);assert(actor(rock).modifiers.some(m=>m.kind==='rock-polish'));rock=advanceBattleTurn(rock,rock.version,'b',{},registry);}
assert(!actor(rock).modifiers.some(m=>m.kind==='rock-polish'));assert.equal(rock.turn.movementRemaining.a,actor(rock).speed.walking??0);
assert(moveResourceAvailable({actionAvailable:false,bonusActionAvailable:true},'1 bonus action'));
assert(!moveResourceAvailable({actionAvailable:true,bonusActionAvailable:false},'1 bonus action'));
// A later initiative slot's one-turn defense must survive the round boundary.
let later=fixture('tackle');later=patch(later,'b',{pokemon:{...target(later).pokemon,learnedMoves:[{moveId:'defense-curl',pp:{kind:'limited',remaining:3}}]}});
later=advanceBattleTurn(later,later.version,'a',{},registry);
later=useBattleMove(later,later.version,registry,{actorId:'b',targetId:'b',moveId:'defense-curl'}).state;
later=advanceBattleTurn(later,later.version,'b',{},registry);
assert.equal(later.turn.round,2);assert.equal(effectiveAC(target(later)),14);
later=advanceBattleTurn(later,later.version,'a',{},registry);
assert.equal(effectiveAC(target(later)),10);
const {tickEnvironment}=require('../src/engine/core/environment.ts');
let weather=patch(fixture('harden'),'a',{modifiers:[{kind:'harden',amount:4,expiresRound:2,expiresOnTurn:true}]});
weather={...weather,rules:{...weather.rules,weather:true},environment:{weather:'hail',terrain:'none',weatherUntil:4,terrainUntil:0}};
assert.equal(actor(tickEnvironment(weather,['a'],registry)).currentHP,192);
console.log('M3B defensive moves: scaling, bonus action, resistance, AC, temporary HP, turn expiry, movement stacking PASS');
const {attackApproachPath,moveApproach,statAttackBonus,statDamageBonus}=require('../src/engine/core/special-moves.ts');
const buff=(s,id,choice)=>useBattleMove(s,s.version,registry,{actorId:'a',targetId:'a',moveId:id,...(choice?{buffChoice:choice}:{})});
let bulk=fixture('bulk-up');assert.throws(()=>buff(bulk,'bulk-up'),/Choose Bulk Up/);
let br=buff(bulk,'bulk-up','attack');assert.equal(statAttackBonus(actor(br.state)),1);assert.equal(effectiveAC(actor(br.state)),10);
assert.equal(br.state.turn.resources.actionAvailable,false);assert.equal(actor(br.state).pokemon.learnedMoves[0].pp.remaining,2);
br=buff(bulk,'bulk-up','ac');assert.equal(statAttackBonus(actor(br.state)),0);assert.equal(effectiveAC(actor(br.state)),11);
bulk=patch(bulk,'a',{modifiers:[...Array.from({length:5},()=>({kind:'bulk-up-attack',expiresRound:11,expiresOnTurn:true})),...Array.from({length:4},()=>({kind:'bulk-up-ac',expiresRound:11,expiresOnTurn:true}))]});
assert.equal(statAttackBonus(actor(buff(bulk,'bulk-up','attack').state)),5);
assert.equal(effectiveAC(actor(buff(bulk,'bulk-up','ac').state)),15);
const claws=patch(fixture('hone-claws'),'a',{modifiers:Array.from({length:3},()=>({kind:'hone-claws',expiresRound:11,expiresOnTurn:true}))});
assert.equal(statDamageBonus(actor(buff(claws,'hone-claws').state)),3);
const shell=buff(patch(fixture('shell-smash'),'a',{modifiers:[{kind:'shell-smash',expiresRound:3,expiresOnTurn:true}]}),'shell-smash').state;
assert.equal(effectiveAC(actor(shell)),9);assert.equal(statAttackBonus(actor(shell)),1);assert.equal(statDamageBonus(actor(shell)),1);assert.equal(actor(shell).modifiers.length,1);assert.equal(actor(shell).modifiers[0].expiresRound,11);
let buffed=patch(fixture('tackle'),'a',{modifiers:[{kind:'bulk-up-attack',expiresRound:11},{kind:'hone-claws',expiresRound:11},{kind:'shell-smash',expiresRound:11}]});
let buffedHit=useBattleMove(buffed,buffed.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[19],manualDamage:[[3]]});
assert.equal(buffedHit.attack.roll.modifier,5);assert.equal(buffedHit.amount,5);
assert.throws(()=>useBattleMove(buffed,buffed.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',buffChoice:'ac',manualAttack:[19],manualDamage:[[3]]}),/Invalid buff choice/);
let expired=buff(fixture('bulk-up'),'bulk-up','attack').state;
for(let i=0;i<10;i++){expired=advanceBattleTurn(expired,expired.version,'a',{},registry);assert.equal(statAttackBonus(actor(expired)),1);expired=advanceBattleTurn(expired,expired.version,'b',{},registry);}
assert.equal(statAttackBonus(actor(expired)),0);
function quickFixture(level=1){
 let s=fixture('quick-attack',level);
 s={...s,rules:{...s.rules,battlefield:'grid',reactions:true,opportunityAttacks:true},battlefieldTerrain:{}};
 s=patch(patch(s,'a',{position:{x:0,y:0,elevation:0},abilityScores:{...scores,dex:18},speed:{walking:30}}),'b',{position:{x:15,y:0,elevation:0}});
 return {...s,turn:{...s.turn,movementRemaining:{...s.turn.movementRemaining,a:0},resources:{actionAvailable:false,bonusActionAvailable:true}}};
}
for(const [i,level] of [1,5,10,17].entries()){
 const s=quickFixture(level),old=JSON.stringify(s),sides=[4,6,8,10][i];
 const path=attackApproachPath(s,actor(s),target(s),5,moveApproach('quick-attack'));assert.equal(path.length,2);
 const q=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:'quick-attack',manualAttack:[20],manualDamage:[[sides,sides]]});
 assert.equal(q.amount,sides*2,'Quick Attack has no MOVE damage bonus');assert.equal(q.quickMovement,10);assert.deepEqual(actor(q.state).position,path.at(-1));
 assert.equal(q.state.version,s.version+1);assert.equal(q.state.turn.movementRemaining.a,0);
 assert.equal(q.state.turn.resources.bonusActionAvailable,false);assert.equal(q.state.turn.resources.actionAvailable,false);
 assert.deepEqual(q.state.reactionAvailable,s.reactionAvailable);assert.equal(actor(q.state).pokemon.learnedMoves[0].pp.remaining,2);assert.equal(JSON.stringify(s),old);
}
let blockedQuick=quickFixture();blockedQuick={...blockedQuick,battlefieldTerrain:Object.fromEntries([-10,-5,0,5,10].map(y=>['5,'+y,'wall']))};
assert.equal(attackApproachPath(blockedQuick,actor(blockedQuick),target(blockedQuick),5,moveApproach('quick-attack')),null);
assert.throws(()=>useBattleMove(blockedQuick,blockedQuick.version,registry,{actorId:'a',targetId:'b',moveId:'quick-attack',manualAttack:[20],manualDamage:[[4,4]]}),/No legal Quick Attack route/);
let adjacent=patch(quickFixture(),'b',{position:{x:5,y:0,elevation:0}});
assert.deepEqual(attackApproachPath(adjacent,actor(adjacent),target(adjacent),5,moveApproach('quick-attack')),[]);
const miss=useBattleMove(quickFixture(),quickFixture().version,registry,{actorId:'a',targetId:'b',moveId:'quick-attack',manualAttack:[1]});
assert.equal(miss.amount,0);assert.equal(miss.quickMovement,10);
console.log('M3C direct stat choices and Quick Attack: caps, duration, damage bonuses, 4 level bands, atomic free approach and blocked paths PASS');
// V2 choice validation and serialization, with fixture-only move selection.
const buffV={...v,combatants:v.combatants.map(c=>c.id==='egg'?{...c,pokemon:{...c.pokemon,learnedMoves:[{moveId:'bulk-up',pp:{kind:'limited',remaining:10}}]}}:c)};
const bc={action:'attack',actorId:'egg',targetId:'egg',moveId:'bulk-up'};
assert.throws(()=>apply(buffV,bc),/Choose Bulk Up/);
const bv=apply(buffV,{...bc,buffChoice:'ac'}).result;
assert.equal(effectiveAC(bv.state.combatants.find(c=>c.id==='egg')),15);
assert.equal(bv.state.combatants.find(c=>c.id==='egg').pokemon.learnedMoves[0].pp.remaining,9);
assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(JSON.stringify(buffV)),{...bc,buffChoice:'ac'}).result)),JSON.parse(JSON.stringify(bv)));
console.log('V2 Bulk Up explicit choice and replay PASS');
const {effectiveScores,saveBoost,criticalBoost,stringPenalty}=require('../src/engine/core/advanced-modifiers.ts');
const {escapeStringShot,applyVolatile}=require('../src/engine/core/battle.ts');
const {statusRestrictions,statusDisadvantages}=require('../src/engine/core/status-rules.ts');
const {withDice}=require('../src/engine/core/random.ts');
const resetAction=s=>({...s,turn:{...s.turn,resources:{actionAvailable:true,bonusActionAvailable:true}}});
const self=(s,id,choice,faces)=>useBattleMove(s,s.version,registry,{actorId:'a',targetId:'a',moveId:id,...(choice?{buffChoice:choice}:{}),...(faces?{manualSequence:faces}:{})});
for(let face=1;face<=6;face++){
 const s=fixture('acupressure'),before=JSON.stringify(s),res=self(s,'acupressure',undefined,[face]),p=actor(res.state);
 assert.equal(p.modifiers.find(m=>m.kind==='acupressure').amount,face);
 assert.equal(statAttackBonus(p),face===1?1:0);assert.equal(statDamageBonus(p),face===2?2:0);
 assert.equal(p.temporaryHP,face===3?10:0);assert.equal(saveBoost(p),face===4?1:0);
 assert.equal(criticalBoost(p),face===5?1:0);assert.equal(effectiveAC(p),face===6?11:10);
 assert.equal(p.pokemon.learnedMoves[0].pp.remaining,2);assert.equal(res.state.turn.resources.actionAvailable,false);
 assert.equal(JSON.stringify(s),before);
 const second=self(resetAction(res.state),'acupressure',undefined,[face===6?1:6]);
 assert.equal(actor(second.state).modifiers.filter(m=>m.kind==='acupressure').length,1);
 assert.equal(actor(second.state).temporaryHP,0);
}
let acu=self(fixture('acupressure'),'acupressure',undefined,[3]).state;
acu=patch(acu,'a',applyDamage(actor(acu),4));assert.equal(actor(acu).temporaryHP,6);
for(let i=0;i<10;i++){acu=advanceBattleTurn(acu,acu.version,'a',{},registry);acu=advanceBattleTurn(acu,acu.version,'b',{},registry);}
assert.equal(actor(acu).temporaryHP,0);assert(!actor(acu).modifiers.some(m=>m.kind==='acupressure'));
let power=patch(fixture('power-trick'),'a',{armorClass:16,abilityScores:{...scores,str:12,dex:14}});
assert.throws(()=>self(power,'power-trick'),/Choose a non-Constitution/);
assert.throws(()=>self(power,'power-trick','con'),/Choose a non-Constitution/);
let pr=self(power,'power-trick','str').state;
assert.equal(effectiveAC(actor(pr)),12);assert.equal(effectiveScores(actor(pr)).str,16);assert.equal(actor(pr).abilityScores.str,12);assert.equal(actor(pr).armorClass,16);
assert.equal(pr.turn.resources.actionAvailable,true);assert.equal(pr.turn.resources.bonusActionAvailable,false);
pr=advanceBattleTurn(pr,pr.version,'a',{},registry);pr=advanceBattleTurn(pr,pr.version,'b',{},registry);assert.equal(effectiveAC(actor(pr)),12);
pr=advanceBattleTurn(pr,pr.version,'a',{},registry);assert.equal(effectiveAC(actor(pr)),16);
let work=self(fixture('work-up'),'work-up').state;assert.equal(statAttackBonus(actor(work)),2);
let dropped=advanceBattleTurn(work,work.version,'a',{},registry);assert.equal(statAttackBonus(actor(dropped)),0);
work=patch(work,'a',{pokemon:{...actor(work).pokemon,learnedMoves:[{moveId:'tackle',pp:{kind:'limited',remaining:3}}]}});
let wr=useBattleMove(work,work.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[1]});
assert.equal(wr.attack.roll.modifier,4);work=advanceBattleTurn(wr.state,wr.state.version,'a',{},registry);assert.equal(statAttackBonus(actor(work)),2);
work=patch(work,'a',applyDamage(actor(work),1));work=advanceBattleTurn(work,work.version,'b',{},registry);work=advanceBattleTurn(work,work.version,'a',{},registry);assert.equal(statAttackBonus(actor(work)),2);
assert.equal(statAttackBonus(applyVolatile(actor(work),'asleep','b',1)),0);
let string=patch(fixture('string-shot'),'b',{speed:{walking:30}});
let sm=useBattleMove(string,string.version,registry,{actorId:'a',targetId:'b',moveId:'string-shot',manualAttack:[1]});assert.equal(stringPenalty(target(sm.state)),0);
for(let i=0;i<3;i++){
 const res=useBattleMove(resetAction(string),string.version,registry,{actorId:'a',targetId:'b',moveId:'string-shot',manualAttack:[19]});
 assert.equal(res.amount,0);assert.equal(target(res.state).currentHP,200);assert.equal(effectiveSpeed(target(res.state)),20-i*10);string=res.state;
}
assert(statusRestrictions(target(string)).restrained);assert(!statusRestrictions(target(string)).incapacitated);assert(statusDisadvantages(target(string),'attack').includes('Restrained'));assert(statusDisadvantages(target(string),'save','dex').includes('Restrained'));
let escape=advanceBattleTurn(string,string.version,'a',{},registry);
const attempt=(s,n)=>withDice([n],true,()=>escapeStringShot({...s,rules:{...s.rules,rollMode:'digital'}},registry,'b')).result;
let fail=attempt(escape,1);assert.equal(stringPenalty(target(fail.state)),30);assert.equal(fail.state.turn.resources.actionAvailable,false);
let freed=attempt(escape,20);assert.equal(stringPenalty(target(freed.state)),0);assert.equal(effectiveSpeed(target(freed.state)),30);assert.equal(freed.state.turn.movementRemaining.b,30);assert(!statusRestrictions(target(freed.state)).restrained);
let vstring={...v,combatants:v.combatants.map(c=>c.id==='egg'?{...c,pokemon:{...c.pokemon,learnedMoves:[{moveId:'string-shot',pp:{kind:'limited',remaining:20}}]}}:c)};
let foe=vstring.combatants.find(c=>c.id!=='egg');let sc={action:'attack',actorId:'egg',targetId:foe.id,moveId:'string-shot'};
let sr2=apply(vstring,sc,[19]);assert.equal(sr2.result.events.attackBreakdown.hpLost,0);assert.equal(stringPenalty(sr2.result.state.combatants.find(c=>c.id===foe.id)),10);
assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(JSON.stringify(vstring)),sc,[19]))),JSON.parse(JSON.stringify(sr2)));
console.log('M3D four moves: six Acupressure faces, replacement/expiry, Power Trick choices and end-turn expiry, Work Up activity, String Shot hit/miss/stack/restraint/escape and V2 replay PASS');
const {concentration,concentrating,stopConcentration,normalizeConcentration,uproarPreventsSleep}=require('../src/engine/core/concentration.ts');
const {resolveBattleTurnStart,resolveBattleTurnEnd}=require('../src/engine/core/battle.ts');
const digitalize=s=>({...s,rules:{...s.rules,rollMode:'digital'}});
for(const id of ['agility','aqua-ring','cotton-guard','calm-mind','uproar']){
 let s=fixture(id),r=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'a',moveId:id});
 assert.equal(concentration(actor(r.state)).kind,id);assert.equal(actor(r.state).pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(concentration(actor(r.state)).expiresRound,id==='uproar'?4:11);
 assert.equal(r.state.turn.resources.bonusActionAvailable,!['agility','aqua-ring'].includes(id));
 assert.equal(r.state.turn.resources.actionAvailable,['agility','aqua-ring'].includes(id));
}
let speed=fixture('agility'),sp=useBattleMove(speed,speed.version,registry,{actorId:'a',targetId:'a',moveId:'agility'}).state;
assert.equal(effectiveSpeed(actor(sp)),effectiveSpeed(actor(speed))+20);assert.equal(sp.turn.movementRemaining.a,speed.turn.movementRemaining.a+20);
sp=patch(sp,'a',{pokemon:{...actor(sp).pokemon,learnedMoves:[{moveId:'cotton-guard',pp:{kind:'limited',remaining:3}}]}});
sp=useBattleMove(sp,sp.version,registry,{actorId:'a',targetId:'a',moveId:'cotton-guard'}).state;
assert.equal(concentration(actor(sp)).kind,'cotton-guard');assert.equal(effectiveSpeed(actor(sp)),effectiveSpeed(actor(speed)));assert.equal(sp.turn.movementRemaining.a,speed.turn.movementRemaining.a);assert.equal(effectiveAC(actor(sp)),12);
let water=patch(fixture('aqua-ring'),'a',{currentHP:100});water=useBattleMove(water,water.version,registry,{actorId:'a',targetId:'a',moveId:'aqua-ring'}).state;
let healTick=resolveBattleTurnEnd(digitalize(water),['a'],{},registry);assert.equal(actor(healTick).currentHP,102);assert(healTick.concentrationEvents.some(x=>x.includes('restored 2 HP')));
let mind=patch(fixture('vine-whip',5),'a',{modifiers:[{kind:'calm-mind',expiresRound:11,expiresOnTurn:true}]});
const mh=useBattleMove(mind,mind.version,registry,{actorId:'a',targetId:'b',moveId:'vine-whip',manualAttack:[19],manualDamage:[[3]]});
const mindStats=getMoveStats(5,scores,registry.getMove('vine-whip').movePower,registry.getSpecies('exeggcute').types,'grass');
assert.equal(mh.damage.rolls[0].expression.modifier,mindStats.modifier+mindStats.stab*2);
let guard=patch(fixture('tackle'),'b',{modifiers:[{kind:'cotton-guard',expiresRound:11,expiresOnTurn:true}]});
let saved=useBattleMove(guard,guard.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualSequence:[19,5,20]});
assert(concentrating(target(saved.state),'cotton-guard'));assert.equal(saved.attack.ac,12);
let broken=useBattleMove(guard,guard.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualSequence:[19,5,1]});
assert(!concentration(target(broken.state)));assert.equal(effectiveAC(target(broken.state)),10);
assert.throws(()=>useBattleMove(guard,guard.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualSequence:[19,5]}),PendingDice);
let fainted=patch(guard,'b',{currentHP:1});let faintHit=useBattleMove(fainted,fainted.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualSequence:[19,5]});
assert.equal(target(faintHit.state).currentHP,0);assert(!concentration(target(faintHit.state)));
let poison=patch(guard,'b',{nonvolatile:{kind:'burned',sourceId:'a',appliedRound:1}});
const burn=withDice([1],true,()=>resolveBattleTurnStart(digitalize(poison),['b'],{},registry)).result;assert(!concentration(target(burn)));
for(const [i,level] of [1,5,10,17].entries()){
 let s=fixture('uproar',level),r=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'a',moveId:'uproar'}).state;
 assert.throws(()=>useBattleMove(resetAction(r),r.version,registry,{actorId:'a',targetId:'b',moveId:'struggle'}),/Uproar prevents/);
 const count=[2,2,3,4][i],sides=[8,10,10,12][i],faces=[1,...Array(count).fill(sides)];
 const tick=withDice(faces,true,()=>resolveBattleTurnStart(digitalize(r),['b'],{},registry));
 assert.equal(target(tick.result).currentHP,200-count*sides);assert.equal(tick.rolls.length,count+1);
 assert.equal(actor(tick.result).currentHP,200);assert(tick.result.concentrationEvents.some(x=>x.includes('failed CON save')));
 const resist=withDice([20],true,()=>resolveBattleTurnStart(digitalize(r),['b'],{},registry)).result;assert.equal(target(resist).currentHP,200);
 assert.equal(actor(withDice([],true,()=>resolveBattleTurnStart(digitalize(r),['a'],{},registry)).result).currentHP,200);
}
let sleeper=patch(fixture('uproar'),'b',{volatile:[{kind:'asleep',sourceId:'a',appliedRound:1,remainingRounds:3}]});
let loud=useBattleMove(sleeper,sleeper.version,registry,{actorId:'a',targetId:'a',moveId:'uproar'}).state;
assert(!has(target(loud),'asleep'));assert(uproarPreventsSleep(loud,target(loud)));
assert(!has(applyVolatile(target(loud),'asleep','a',1,loud,registry),'asleep'));
let ranged=patch(patch({...loud,rules:{...loud.rules,battlefield:'grid'}},'a',{position:{x:0,y:0,elevation:0}}),'b',{position:{x:35,y:0,elevation:0}});
assert(!uproarPreventsSleep(ranged,target(ranged)));assert.equal(withDice([],true,()=>resolveBattleTurnStart(digitalize(ranged),['b'],{},registry)).result.combatants.find(c=>c.id==='b').currentHP,200);
let expires={...loud,turn:{...loud.turn,round:4}};
expires=resolveBattleTurnStart(digitalize(expires),['a'],{},registry);assert(!concentration(actor(expires)));
let uV={...v,combatants:v.combatants.map(c=>({...c,position:{x:c.id==='egg'?0:5,y:0,elevation:0},...(c.id==='egg'?{pokemon:{...c.pokemon,learnedMoves:[{moveId:'uproar',pp:{kind:'limited',remaining:5}}]}}:{})}))};
let uc={action:'attack',actorId:'egg',targetId:'egg',moveId:'uproar'},uv=apply(uV,uc).result.state;
assert(concentrating(uv.combatants.find(c=>c.id==='egg'),'uproar'));
const endU={action:'end-turn',actorId:'egg'};
assert.throws(()=>apply(uv,endU),PendingDice);
const uRes=apply(uv,endU,[1,2,3]);assert(uRes.result.message.includes('Uproar'));assert.equal(uRes.rolls.length,3);
assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(JSON.stringify(uv)),endU,[1,2,3]))),JSON.parse(JSON.stringify(uRes)));
console.log('M4A concentration: 5 moves, PP and resources, one active effect, expiry, interruption, recurring heals, Uproar scaling and sleep, physical V2 replay PASS');
const {cancelConcentration,barrierBonus,protectedBy}=require('../src/engine/core/concentration.ts');
const addAlly=(s,id='ally',position={x:5,y:0,elevation:0})=>({...s,combatants:[...s.combatants,{...actor(s),id,name:id,position,pokemon:{...actor(s).pokemon,id}}]});
let bs=fixture('barrier');bs=patch(patch({...bs,rules:{...bs.rules,battlefield:'grid'}},'a',{position:{x:0,y:0,elevation:0}}),'b',{position:{x:10,y:0,elevation:0}});bs=addAlly(bs);bs=addAlly(bs,'far',{x:10,y:5,elevation:0});
const bcast=useBattleMove(bs,bs.version,registry,{actorId:'a',targetId:'a',moveId:'barrier'}).state;
const allyIn=s=>s.combatants.find(c=>c.id==='ally');
assert.equal(effectiveAC(actor(bcast),bcast),12);assert.equal(effectiveAC(allyIn(bcast),bcast),12);assert.equal(effectiveAC(target(bcast),bcast),10);assert.equal(effectiveAC(bcast.combatants.find(c=>c.id==='far'),bcast),10);
let movedBarrier=patch(bcast,'a',{position:{x:20,y:0,elevation:0}});assert.equal(effectiveAC(allyIn(movedBarrier),movedBarrier),10);
let duplicate=patch(bcast,'ally',{modifiers:[{kind:'barrier',expiresRound:11,expiresOnTurn:true}]});assert.equal(effectiveAC(actor(duplicate),duplicate),12);
let lostBarrier=patch(bcast,'a',{currentHP:0});assert.equal(effectiveAC(allyIn(lostBarrier),lostBarrier),10);
assert.throws(()=>cancelConcentration(bcast,'b'),/current actor/);
let cancelled=cancelConcentration(bcast,'a');assert.equal(cancelled.state.version,bcast.version+1);assert.deepEqual(cancelled.state.turn.resources,bcast.turn.resources);assert.equal(actor(cancelled.state).pokemon.learnedMoves[0].pp.remaining,2);assert.equal(effectiveAC(allyIn(cancelled.state),cancelled.state),10);assert.throws(()=>cancelConcentration(cancelled.state,'a'),/No active concentration/);
const cancelledAgility=cancelConcentration(useBattleMove(fixture('agility'),fixture('agility').version,registry,{actorId:'a',targetId:'a',moveId:'agility'}).state,'a').state;
assert.equal(cancelledAgility.turn.movementRemaining.a,fixture('agility').turn.movementRemaining.a);
assert.equal(cancelledAgility.turn.resources.bonusActionAvailable,false);
let sg=patch(patch({...fixture('safeguard'),rules:{...fixture('safeguard').rules,battlefield:'grid'}},'a',{position:{x:0,y:0,elevation:0},nonvolatile:{kind:'burned',sourceId:'b',appliedRound:1}}),'b',{position:{x:10,y:0,elevation:0}});
sg=addAlly(sg,'ally',{x:50,y:0,elevation:0});sg=addAlly(sg,'far',{x:55,y:0,elevation:0});
const shield=useBattleMove(sg,sg.version,registry,{actorId:'a',targetId:'a',moveId:'safeguard'}).state;
assert(protectedBy(actor(shield),'safeguard'));assert(protectedBy(allyIn(shield),'safeguard'));assert(!protectedBy(target(shield),'safeguard'));assert(!protectedBy(shield.combatants.find(c=>c.id==='far'),'safeguard'));assert.equal(actor(shield).nonvolatile.kind,'burned');
assert(!has(applyVolatile(allyIn(shield),'asleep','b',1,shield,registry),'asleep'));assert(has(applyVolatile(target(shield),'asleep','a',1,shield,registry),'asleep'));
const {applyNonvolatile}=require('../src/engine/core/battle.ts');assert(!has(applyNonvolatile({...allyIn(shield),nonvolatile:undefined},'poisoned','b',1,registry,shield),'poisoned'));
let expiredShield=useBattleMove(fixture('safeguard'),fixture('safeguard').version,registry,{actorId:'a',targetId:'a',moveId:'safeguard'}).state;
for(let i=0;i<3;i++){expiredShield=advanceBattleTurn(expiredShield,expiredShield.version,'a',{},registry);expiredShield=advanceBattleTurn(expiredShield,expiredShield.version,'b',{},registry);}
assert(!protectedBy(actor(expiredShield),'safeguard'));
let mist=patch(fixture('mist'),'b',{modifiers:[{kind:'growl',expiresRound:11}]});
mist=useBattleMove(mist,mist.version,registry,{actorId:'a',targetId:'b',moveId:'mist'}).state;
assert(protectedBy(target(mist),'mist'));assert(target(mist).modifiers.some(m=>m.kind==='growl'));
let ms=patch(fixture('string-shot'),'b',{modifiers:target(mist).modifiers});
const blockedString=useBattleMove(ms,ms.version,registry,{actorId:'a',targetId:'b',moveId:'string-shot',manualAttack:[19]});
assert.equal(stringPenalty(target(blockedString.state)),0);assert.equal(blockedString.effectPrevented,'Mist prevented the speed reduction');
ms=patch(fixture('growl'),'b',{modifiers:target(mist).modifiers});
const blockedGrowl=useBattleMove(ms,ms.version,registry,{actorId:'a',targetId:'b',moveId:'growl',manualAttack:[1]});
assert.equal(target(blockedGrowl.state).modifiers.filter(m=>m.kind==='growl').length,1);
assert(has(applyVolatile(target(mist),'asleep','a',1,mist,registry),'asleep'));
const cancelU={action:'end-concentration',actorId:'egg'},cancelResult=apply(uv,cancelU);
assert(!concentration(cancelResult.result.state.combatants.find(c=>c.id==='egg')));assert.deepEqual(cancelResult.result.state.turn.resources,uv.turn.resources);assert.equal(cancelResult.rolls.length,0);
assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(JSON.stringify(uv)),cancelU))),JSON.parse(JSON.stringify(cancelResult)));
assert.throws(()=>apply(cancelResult.result.state,cancelU),/No active concentration/);
const silent=apply(cancelResult.result.state,endU);assert.equal(silent.rolls.length,0);
console.log('M4B: moving Barrier aura, nonstacking and cleanup, Safeguard range/expiry/status immunity, Mist negative stat protection, free cancellation and replay PASS');
const {tailwindActive,growthSides,concentrationRollDice,reconcileMovement}=require('../src/engine/core/concentration.ts');
const {tacticalRoutes,tacticalRoute}=require('../src/engine/core/tactical-prototype.ts');
for(const id of ['tailwind','meditate','growth','sharpen','nasty-plot']){
 const s=fixture(id),r=self(s,id).state;
 assert(concentrating(actor(r),id));assert.equal(actor(r).pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(r.turn.resources.actionAvailable,false);assert.equal(concentration(actor(r)).expiresRound,11);
 assert(!concentration(actor(cancelConcentration(r,'a').state)));
}
let tw=patch(patch({...fixture('tailwind'),rules:{...fixture('tailwind').rules,battlefield:'grid'}},'a',{position:{x:0,y:0,elevation:0},speed:{walking:30}}),'b',{position:{x:15,y:15,elevation:0}});
tw={...tw,turn:{...tw.turn,movementRemaining:{a:30}}};
tw=addAlly(tw,'ally',{x:30,y:0,elevation:0});tw=addAlly(tw,'far',{x:35,y:0,elevation:0});
tw=self(tw,'tailwind').state;
assert.equal(effectiveSpeed(actor(tw),'walking',tw),60);assert.equal(tw.turn.movementRemaining.a,60);
assert.equal(effectiveSpeed(allyIn(tw),'walking',tw),60);assert.equal(effectiveSpeed(tw.combatants.find(c=>c.id==='far'),'walking',tw),30);
assert(!tailwindActive(target(tw),tw));
const twoWinds=patch(tw,'ally',{modifiers:[{kind:'tailwind',expiresRound:11,expiresOnTurn:true}]});
assert.equal(effectiveSpeed(actor(twoWinds),'walking',twoWinds),60);
assert.equal(cancelConcentration(tw,'a').state.turn.movementRemaining.a,30);
let walkingAlly={...tw,initiative:[...tw.initiative,{id:'ally',combatantIds:['ally'],initiative:0}],turn:{...tw.turn,slotIndex:2,movementRemaining:{ally:60},resources:{actionAvailable:true,bonusActionAvailable:true}}};
const bounds={minX:-30,maxX:40,minY:-30,maxY:40};
// Outside the aura, movement debt prevents repeatedly gaining bonus distance.
walkingAlly={...walkingAlly,combatants:walkingAlly.combatants.filter(c=>c.id!=='far')};
const route=tacticalRoute(walkingAlly,registry,'ally',[{x:35,y:0,elevation:0}],{},'walking',[],true).state;
assert.equal(route.turn.movementRemaining.ally,25);
const returned=tacticalRoute(route,registry,'ally',[{x:30,y:0,elevation:0}],{},'walking',[],true).state;
assert.equal(returned.turn.movementRemaining.ally,50);
const routeMap=tacticalRoutes(walkingAlly,'ally',{},bounds);
assert(routeMap.has('40,0,0'));assert.equal(routeMap.get('40,0,0').cost,10);
const spent={...walkingAlly,turn:{...walkingAlly.turn,movementRemaining:{ally:5}}};
const out=tacticalRoute(spent,registry,'ally',[{x:35,y:0,elevation:0}],{},'walking',[],true).state;
assert.equal(out.turn.movementRemaining.ally,0);assert.equal(out.turn.movementDebt.ally,30);
const back=reconcileMovement(patch(out,'ally',{position:{x:30,y:0,elevation:0}}),out);
assert.equal(back.turn.movementRemaining.ally,0);
assert.throws(()=>tacticalRoute(spent,registry,'ally',[{x:35,y:0,elevation:0},{x:40,y:0,elevation:0}],{},'walking',[],true),/Insufficient movement/);
for(const level of [1,10]){
 const sides=level===1?4:6;
 let s=fixture('growth',level);s=addAlly(s);
 let g=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'ally',moveId:'growth'}).state;
 assert.equal(concentration(actor(g)).targetId,'ally');assert.equal(growthSides(actor(g),g),0);assert.equal(growthSides(allyIn(g),g),sides);
 assert.equal(growthSides(allyIn(cancelConcentration(g,'a').state),cancelConcentration(g,'a').state),0);
 let sh=patch(fixture('tackle',level),'a',{modifiers:[{kind:'sharpen',expiresRound:11,expiresOnTurn:true}]});
 let hit=useBattleMove(sh,sh.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[5,sides],manualDamage:[Array(level===1?1:2).fill(3)]});
 assert.equal(hit.attack.roll.natural,5);assert.equal(hit.attack.roll.total,5+getMoveStats(level,scores,registry.getMove('tackle').movePower,registry.getSpecies('exeggcute').types,'normal').attackBonus+sides);
 assert.deepEqual(hit.attack.roll.bonusDice,[{label:'Sharpen',sides,value:sides}]);
 assert.equal(hit.attack.critical,false);
 let gr=patch(fixture('tackle',level),'a',{modifiers:[{kind:'growth',targetId:'a',expiresRound:11,expiresOnTurn:true}]});
 assert.throws(()=>useBattleMove(gr,gr.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualSequence:[5]}),PendingDice);
 let miss=useBattleMove(gr,gr.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[1,sides]});
 assert.equal(miss.attack.hit,false);assert.equal(miss.attack.roll.natural,1);
 let save=patch(fixture('growl',level),'b',{modifiers:[{kind:'growth',targetId:'b',expiresRound:11,expiresOnTurn:true}]});
 let savedGrowl=useBattleMove(save,save.version,registry,{actorId:'a',targetId:'b',moveId:'growl',manualAttack:[15,sides]});
 assert.equal(savedGrowl.save.roll.bonusDice[0].value,sides);assert(savedGrowl.save.success);
}
const med=patch(fixture('tackle'),'a',{modifiers:[{kind:'meditate',expiresRound:11,expiresOnTurn:true}]});
const medHit=useBattleMove(med,med.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[19],manualDamage:[[3]]});
assert.equal(medHit.attack.roll.modifier,4);
const nasty=patch(fixture('confusion'),'a',{modifiers:[{kind:'nasty-plot',expiresRound:11,expiresOnTurn:true}],abilityScores:{...scores,wis:14}});
const nHit=useBattleMove(nasty,nasty.version,registry,{actorId:'a',targetId:'b',moveId:'confusion',manualAttack:[3,12],manualDamage:[[3]]});
assert.equal(nHit.attack.roll.condition,'advantage');assert.equal(nHit.attack.roll.natural,12);
const nSave=patch(fixture('growl'),'a',{modifiers:[{kind:'nasty-plot',expiresRound:11,expiresOnTurn:true}]});
const nDebuff=useBattleMove(nSave,nSave.version,registry,{actorId:'a',targetId:'b',moveId:'growl',manualAttack:[20,1]});
assert.equal(nDebuff.save.roll.condition,'disadvantage');assert.equal(nDebuff.save.success,false);
const gv={...v,combatants:v.combatants.map(c=>c.id==='egg'?{...c,modifiers:[{kind:'growth',targetId:'egg',expiresRound:11,expiresOnTurn:true}],pokemon:{...c.pokemon,learnedMoves:[{moveId:'tackle',pp:{kind:'limited',remaining:3}}]}}:{...c,position:{x:5,y:0,elevation:0}})};
const gv2={...gv,combatants:gv.combatants.map(c=>c.id==='egg'?{...c,position:{x:0,y:0,elevation:0}}:c)};
const gc={action:'attack',actorId:'egg',targetId:gv2.combatants.find(c=>c.id!=='egg').id,moveId:'tackle'};
assert.throws(()=>apply(gv2,gc,[10]),PendingDice);
const gResult=apply(gv2,gc,[19,3,2]);
assert.equal(gResult.result.events.attackBreakdown.accuracy.bonusDice[0].value,3);
assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(JSON.stringify(gv2)),gc,[19,3,2]))),JSON.parse(JSON.stringify(gResult)));
console.log('M4C five concentration moves: dynamic Tailwind route/budget/debt, Growth target links and dice, Sharpen scaling, Meditate, Nasty Plot and V2 replay PASS');
const dashState=tacticalAction({...walkingAlly,turn:{...walkingAlly.turn,resources:{actionAvailable:true,bonusActionAvailable:true}}},'ally','dash').state;
assert.equal(dashState.turn.movementRemaining.ally,120);
const dashOut=tacticalRoute(dashState,registry,'ally',[{x:35,y:0,elevation:0}],{},'walking',[],true).state;
assert.equal(dashOut.turn.movementRemaining.ally,55);
const medSave=patch(fixture('growl'),'b',{modifiers:[{kind:'meditate',expiresRound:11,expiresOnTurn:true}]});
const medSaveR=useBattleMove(medSave,medSave.version,registry,{actorId:'a',targetId:'b',moveId:'growl',manualAttack:[12]});
assert.equal(medSaveR.save.roll.modifier,registry.getSpecies('squirtle').savingThrows.includes('wis')?4:0);
// M4D: additional self concentration modifiers.
const simpleConcentration=['minimize','coil','defend-order','dragon-dance','quiver-dance','shift-gear','tail-glow'];
const {statAttackBonus:statAtkM4D,statDamageBonus:statDmgM4D}=require('../src/engine/core/special-moves.ts');
for(const id of simpleConcentration)for(const level of [1,5,10,17]){
 const s=fixture(id,level),r=self(s,id).state,p=actor(r);
 assert(supported.has(id));assert(concentrating(p,id));
 assert.equal(p.pokemon.learnedMoves[0].pp.remaining,2);assert.equal(r.turn.resources.actionAvailable,false);
 assert.equal(concentration(p).expiresRound,11);
 const ac=id==='minimize'?2:id==='coil'?1:id==='quiver-dance'?(level>=10?2:1):id==='defend-order'?(level>=17?4:level>=10?3:level>=5?2:1):0;
 assert.equal(effectiveAC(p,r),p.armorClass+ac);
 const buff=['coil','quiver-dance','shift-gear'].includes(id)?1:0;
 assert.equal(statAtkM4D(p),buff);assert.equal(statDmgM4D(p),buff);
 const base=p.speed.walking;assert.equal(effectiveSpeed(p,'walking',r),base?(base+(id==='shift-gear'?10:0)):0);
 const canceled=cancelConcentration(r,'a').state;
 assert(!concentration(actor(canceled)));assert.equal(effectiveAC(actor(canceled),canceled),p.armorClass);
 assert.equal(statAtkM4D(actor(canceled)),0);assert.equal(effectiveSpeed(actor(canceled),'walking',canceled),base);
}
for(const id of ['coil','quiver-dance','shift-gear','dragon-dance','tail-glow']){
 let s=patch(fixture('confusion'),'a',{modifiers:[{kind:id,expiresRound:11,expiresOnTurn:true}]});
 const result=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:'confusion',manualAttack:[19],manualDamage:[[3]]});
 const stats=getMoveStats(1,scores,registry.getMove('confusion').movePower,registry.getSpecies('exeggcute').types,'psychic');
 const flat=['coil','quiver-dance','shift-gear'].includes(id)?1:0;
 assert.equal(result.attack.roll.modifier,stats.attackBonus+flat+(id==='dragon-dance'?stats.proficiency:0));
 assert.equal(result.amount,Math.floor((3+stats.damageBonus+flat+(id==='tail-glow'?stats.stab:0))*typeMultiplier('psychic',registry.getSpecies('squirtle'))));
}
const dv={...gv2,combatants:gv2.combatants.map(c=>c.id==='egg'?{...c,modifiers:[],pokemon:{...c.pokemon,learnedMoves:[{moveId:'minimize',pp:{kind:'limited',remaining:3}}]}}:c)};
const dcM4D={action:'attack',actorId:'egg',targetId:'egg',moveId:'minimize'};
const drM4D=apply(dv,dcM4D);
assert(concentrating(drM4D.result.state.combatants.find(c=>c.id==='egg'),'minimize'));
assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(JSON.stringify(dv)),dcM4D))),JSON.parse(JSON.stringify(drM4D)));
console.log('M4D seven self concentration buffs: scaling, cancellation, attack/damage and V2 replay PASS');
// M4E: timed concentration and reactive effects.
const {concentrationAdvantage,rageDamageBonus,chargeReady}=require('../src/engine/core/concentration.ts');
for(const id of ['charge','rage','acid-armor','cosmic-power'])for(const level of [1,5,10,17]){
 const s=fixture(id,level),r=self(s,id).state,p=actor(r);
 assert(supported.has(id));assert(concentrating(p,id));assert.equal(p.pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(r.turn.resources.actionAvailable,id==='rage');assert.equal(r.turn.resources.bonusActionAvailable,id!=='rage');
 assert.equal(concentration(p).expiresRound,id==='charge'?2:11);
 assert.equal(effectiveAC(p,r),p.armorClass+(['charge','acid-armor'].includes(id)?2:0));
 assert(!concentration(actor(cancelConcentration(r,'a').state)));
}
let chargeM4E=self(fixture('charge'),'charge').state;
assert(!chargeReady(actor(chargeM4E),chargeM4E));
chargeM4E=resolveBattleTurnStart(digitalize({...chargeM4E,turn:{...chargeM4E.turn,round:2,resources:{actionAvailable:true,bonusActionAvailable:true}}}),['a'],{},registry);
assert(chargeReady(actor(chargeM4E),chargeM4E));assert.equal(effectiveAC(actor(chargeM4E),chargeM4E),10);
chargeM4E=patch({...chargeM4E,rules:{...chargeM4E.rules,rollMode:'manual'}},'a',{pokemon:{...actor(chargeM4E).pokemon,learnedMoves:[{moveId:'confusion',pp:{kind:'limited',remaining:3}}]}});
const chargeHit=useBattleMove(chargeM4E,chargeM4E.version,registry,{actorId:'a',targetId:'b',moveId:'confusion',manualAttack:[14],manualDamage:[[3]]});
const chargeStats=getMoveStats(1,scores,registry.getMove('confusion').movePower,registry.getSpecies('exeggcute').types,'psychic');
assert.equal(chargeHit.amount,Math.floor((3+chargeStats.damageBonus+chargeStats.stab)*typeMultiplier('psychic',registry.getSpecies('squirtle'))));
assert(!concentration(actor(resolveBattleTurnEnd(digitalize(chargeHit.state),['a'],{},registry))));
for(const [level,bonus] of [[1,1],[5,2],[10,4],[17,6]]){
 const s=self(fixture('rage',level),'rage').state,p=actor(s);
 assert.equal(rageDamageBonus(p),bonus);assert.deepEqual(concentrationAdvantage(p,'ability','str'),['Rage']);assert.deepEqual(concentrationAdvantage(p,'save','str'),[]);
 assert.equal(damageAfterDefense(p,10,'normal'),5);assert.equal(damageAfterDefense(p,10,'fire'),10);assert.equal(damageAfterDefense(p,5,'normal',0.5),5);
 assert(!concentration(actor(resolveBattleTurnEnd(digitalize(s),['a'],{},registry))));
 const active=patch(s,'a',{workUpActivity:true});
 assert(concentrating(actor(resolveBattleTurnEnd(digitalize(active),['a'],{},registry)),'rage'));
}
const rageMulti=patch(fixture('barrage'),'a',{modifiers:[{kind:'rage',expiresRound:11,expiresOnTurn:true}]});
const rageR=useBattleMove(rageMulti,rageMulti.version,registry,{actorId:'a',targetId:'b',moveId:'barrage',manualSequence:[14,3,2,2,2]});
const noRageR=useBattleMove(fixture('barrage'),fixture('barrage').version,registry,{actorId:'a',targetId:'b',moveId:'barrage',manualSequence:[14,3,2,2,2]});
assert.equal(rageR.amount-noRageR.amount,1);
let cosmic=patch(fixture('growl'),'b',{modifiers:[{kind:'cosmic-power',expiresRound:11,expiresOnTurn:true}]});
let cosmicR=useBattleMove(cosmic,cosmic.version,registry,{actorId:'a',targetId:'b',moveId:'growl',manualAttack:[1,20]});
assert.equal(cosmicR.save.roll.condition,'advantage');assert(cosmicR.save.success);
cosmic=patch(cosmic,'b',{volatile:[{kind:'flinched',sourceId:'a',appliedRound:1,remainingRounds:1}]});
cosmicR=useBattleMove(cosmic,cosmic.version,registry,{actorId:'a',targetId:'b',moveId:'growl',manualAttack:[14]});
assert.equal(cosmicR.save.roll.condition,'normal');
for(const level of [1,10]){
 const s=patch(fixture('tackle'),'b',{level,modifiers:[{kind:'acid-armor',expiresRound:11,expiresOnTurn:true,dc:12}]});
 const faces=[19,3,20,1,...Array(level>=10?2:1).fill(4)];
 const acid=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualSequence:faces});
 assert.equal(actor(acid.state).currentHP,200-Math.floor((level>=10?8:4)*typeMultiplier('poison',registry.getSpecies('exeggcute'))));
 assert(acid.state.concentrationEvents.some(x=>x.includes('Acid Armor')));
 assert.throws(()=>useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualSequence:faces.slice(0,-1)}),PendingDice);
 const saved=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualSequence:[19,3,20,20]});
 assert.equal(actor(saved.state).currentHP,200);assert(saved.state.concentrationEvents.some(x=>x.includes('resisted')));
 const miss=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualSequence:[1]});assert.equal(actor(miss.state).currentHP,200);
 const ranged=patch(fixture('ember'),'b',{modifiers:target(s).modifiers});
 const rangedR=useBattleMove(ranged,ranged.version,registry,{actorId:'a',targetId:'b',moveId:'ember',manualSequence:[14,3,20]});assert.equal(actor(rangedR.state).currentHP,200);
}
const acidV={...gv2,combatants:gv2.combatants.map(c=>c.id==='egg'?{...c,modifiers:[],pokemon:{...c.pokemon,learnedMoves:[{moveId:'tackle',pp:{kind:'limited',remaining:3}}]}}:{...c,modifiers:[{kind:'acid-armor',expiresRound:11,expiresOnTurn:true,dc:12}]})};
const acidCommand={action:'attack',actorId:'egg',targetId:acidV.combatants.find(c=>c.id!=='egg').id,moveId:'tackle'};
const acidVResult=apply(acidV,acidCommand,[19,3,20,1,4]);
assert(acidVResult.result.message.includes('Acid Armor'));assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(JSON.stringify(acidV)),acidCommand,[19,3,20,1,4]))),JSON.parse(JSON.stringify(acidVResult)));
console.log('M4E Charge phase timing, Rage once-per-move/resistance/activity, Cosmic Power advantage and cancellation, Acid Armor reactive damage and V2 replay PASS');
// M4F: linked concentration, direct attack and delayed status.
const {moveRestriction,linkedConcentration}=require('../src/engine/core/concentration.ts');
const {battleMoveTargets}=require('../src/engine/core/support-moves.ts');
for(const id of ['disable','feather-dance','imprison','taunt']){
 const s=fixture(id),before=JSON.stringify(s);
 const fail=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualSequence:id==='disable'?[1,4,2,1]:[1]});
 assert.equal(fail.save.success,false);assert(concentrating(actor(fail.state),id));assert.equal(concentration(actor(fail.state)).targetId,'b');
 assert.equal(actor(fail.state).pokemon.learnedMoves[0].pp.remaining,2);assert.equal(JSON.stringify(s),before);
 assert(!concentration(actor(cancelConcentration(fail.state,'a').state)));
 const pass=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualSequence:[20]});
 assert(pass.save.success);assert(!concentration(actor(pass.state)));
}
let ds=fixture('disable');ds=patch(ds,'b',{pokemon:{...target(ds).pokemon,learnedMoves:[{moveId:'tackle',pp:{kind:'limited',remaining:3}},{moveId:'bite',pp:{kind:'limited',remaining:3}}]}});
const disabled=useBattleMove(ds,ds.version,registry,{actorId:'a',targetId:'b',moveId:'disable',manualSequence:[1,4,1]}).state;
assert.equal(concentration(actor(disabled)).moveId,'bite');assert(moveRestriction(disabled,target(disabled),'bite'));assert(!moveRestriction(disabled,target(disabled),'tackle'));
const turnB=s=>({...s,turn:{...s.turn,slotIndex:1,resources:{actionAvailable:true,bonusActionAvailable:true}}});
const db=turnB(disabled);
assert.throws(()=>useBattleMove(db,db.version,registry,{actorId:'b',targetId:'a',moveId:'bite',manualSequence:[19,3]}),/Disabled/);
assert(!battleMoveTargets(db,target(db),'bite').length);
assert(!moveRestriction(cancelConcentration(disabled,'a').state,target(disabled),'bite'));
let fd=useBattleMove(fixture('feather-dance'),fixture('feather-dance').version,registry,{actorId:'a',targetId:'b',moveId:'feather-dance',manualSequence:[1]}).state;
fd=turnB(fd);
const fr=useBattleMove(fd,fd.version,registry,{actorId:'b',targetId:'a',moveId:'tackle',manualSequence:[19,3,20]});
assert.equal(fr.attack.roll.modifier,0);
let im=fixture('imprison');im=patch(im,'a',{pokemon:{...actor(im).pokemon,learnedMoves:[...actor(im).pokemon.learnedMoves,{moveId:'tackle',pp:{kind:'limited',remaining:3}}]}});
im=useBattleMove(im,im.version,registry,{actorId:'a',targetId:'b',moveId:'imprison',manualSequence:[1]}).state;assert(moveRestriction(im,target(im),'tackle'));
let ta=useBattleMove(fixture('taunt'),fixture('taunt').version,registry,{actorId:'a',targetId:'b',moveId:'taunt',manualSequence:[1]}).state;
assert(!moveRestriction(ta,target(ta),'tackle','a',true));assert(moveRestriction(ta,target(ta),'growl','a',false));assert(moveRestriction(ta,target(ta),'tackle','other',true));
const secondTaunter={...actor(ta),id:'c',modifiers:[{kind:'taunt',targetId:'b',expiresRound:10}]};
const multiTaunt={...ta,combatants:[...ta.combatants,secondTaunter]};
assert(!moveRestriction(multiTaunt,target(multiTaunt),'tackle','a',true));assert(!moveRestriction(multiTaunt,target(multiTaunt),'tackle','c',true));assert(moveRestriction(multiTaunt,target(multiTaunt),'tackle','other',true),'multiple Taunts allow attacking any active Taunt caster');
for(const [level,i] of [1,5,10,17].map((l,i)=>[l,i])){
 const s=fixture('charge-beam',level),[count,sides]=['1d8','2d6','4d4','3d10'][i].split('d').map(Number);
 const hit=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:'charge-beam',manualAttack:[19],manualDamage:[Array(count).fill(sides)]});
 const stats=getMoveStats(level,scores,registry.getMove('charge-beam').movePower,registry.getSpecies('exeggcute').types,'electric');
 assert.equal(hit.damage.subtotal,count*sides+stats.damageBonus+stats.proficiency);
}
const fake=fixture('fake-out'),fakeR=useBattleMove(fake,fake.version,registry,{actorId:'a',targetId:'b',moveId:'fake-out',manualAttack:[19],manualDamage:[[3]]});assert(has(target(fakeR.state),'flinched'));
const late={...fake,turn:{...fake.turn,round:2}};assert.throws(()=>useBattleMove(late,late.version,registry,{actorId:'a',targetId:'b',moveId:'fake-out',manualAttack:[19],manualDamage:[[3]]}),/round one/);
const feint=fixture('feint-attack'),feintR=useBattleMove(feint,feint.version,registry,{actorId:'a',targetId:'b',moveId:'feint-attack',manualAttack:[2,19],manualDamage:[[3]]});assert.equal(feintR.attack.roll.condition,'advantage');assert.equal(feintR.attack.roll.natural,19);
let yawn=fixture('yawn');yawn=useBattleMove(yawn,yawn.version,registry,{actorId:'a',targetId:'b',moveId:'yawn'}).state;assert(!has(target(yawn),'asleep'));assert(target(yawn).modifiers.some(m=>m.kind==='yawn'));
yawn=resolveBattleTurnEnd(digitalize(yawn),['a'],{},registry);assert(!has(target(yawn),'asleep'));yawn=resolveBattleTurnEnd(digitalize(yawn),['b'],{},registry);assert(has(target(yawn),'asleep'));assert(!target(yawn).modifiers.some(m=>m.kind==='yawn'));
const disableV={...gv2,combatants:gv2.combatants.map(c=>c.id==='egg'?{...c,modifiers:[],pokemon:{...c.pokemon,learnedMoves:[{moveId:'disable',pp:{kind:'limited',remaining:3}}]}}:c)};
const disableCmd={action:'attack',actorId:'egg',targetId:disableV.combatants.find(c=>c.id!=='egg').id,moveId:'disable'};
assert.throws(()=>apply(disableV,disableCmd,[1]),PendingDice);
const disableResult=apply(disableV,disableCmd,[1,1]);assert(concentrating(disableResult.result.state.combatants.find(c=>c.id==='egg'),'disable'));assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(JSON.stringify(disableV)),disableCmd,[1,1]))),JSON.parse(JSON.stringify(disableResult)));
console.log('M4F linked restrictions, Disable rerolls, save success/fail, cancellation, starter attacks, delayed Yawn, V2 replay PASS');
// Catalog batch: explicit handbook attack rules.
const directCatalogBatch=[["bubble-beam",80,"water",["1d10","2d8","5d4","4d8"]],["dragon-claw",5,"dragon",["2d6","2d8","4d6","6d6"]],["dragon-pulse",50,"dragon",["2d6","2d8","4d6","6d6"]],["x-scissor",5,"bug",["2d6","2d8","4d6","6d6"]],["air-cutter",30,"flying",["1d10","2d8","5d4","4d8"],19],["karate-chop",5,"fighting",["1d8","2d6","4d4","3d10"],19],["night-slash",5,"dark",["1d12","2d8","2d12","6d6"],19],["psycho-cut",30,"psychic",["1d12","2d8","2d12","6d6"],19],["razor-leaf",80,"grass",["1d8","2d6","4d4","3d10"],19],["slash",5,"normal",["1d12","2d8","2d12","6d6"],19],["cross-poison",5,"poison",["1d12","2d8","2d12","6d6"],19,"poisoned",19],["dark-pulse",30,"dark",["2d6","2d8","4d6","6d6"],null,"flinched",17],["iron-head",5,"steel",["2d6","2d8","4d6","6d6"],null,"flinched",16],["poison-jab",5,"poison",["2d6","2d8","4d6","6d6"],null,"poisoned",16],["thunderbolt",60,"electric",["2d8","2d10","3d10","4d12"],null,"paralyzed",19],["water-pulse",30,"water",["1d10","2d8","5d4","4d8"],null,"confused",17]];
directCatalogBatch.push(...[["aqua-tail",5,"water",["2d8","2d10","3d10","4d12"]],["heart-stamp",5,"psychic",["1d10","2d8","5d4","4d8"]],["hyper-voice",30,"normal",["2d8","2d10","3d10","4d12"]],["leafage",40,"grass",["1d6","1d12","2d8","4d6"]],["mega-kick",5,"normal",["2d10","3d8","4d10","7d8"]],["mega-punch",5,"normal",["2d6","2d8","4d6","6d6"]],["power-gem",40,"rock",["2d6","2d8","4d6","6d6"]],["power-whip",5,"grass",["2d10","3d8","4d10","7d8"]],["psyshock",30,"psychic",["2d6","2d8","4d6","6d6"]],["psystrike",30,"psychic",["2d6","2d12","4d8","8d6"]],["rock-throw",100,"rock",["1d8","2d6","4d4","3d10"]],["seed-bomb",30,"grass",["2d6","2d8","4d6","6d6"]],["slam",5,"normal",["2d6","2d8","4d6","6d6"]],["steel-wing",5,"steel",["1d12","2d8","2d12","6d6"]]]);
for(const [id,range,type,dice,crit,status,threshold] of directCatalogBatch){
 assert(supported.has(id));
 for(const [i,level] of [1,5,10,17].entries()){
  const s=fixture(id,level),[count,sides]=dice[i].split('d').map(Number);
  assert.equal(battleMoveRange(registry,actor(s),id),range);
  const natural=crit??20,faces=Array(count*2).fill(2);
  const r=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[natural],manualDamage:[faces]});
  assert(r.attack.critical,id);assert.equal(r.damage.rolls[0].expression.sides,sides);assert.equal(r.damage.rolls[0].rolls.length,count*2);
  const stats=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,type);
  assert.equal(r.amount,Math.floor((count*4+stats.damageBonus)*typeMultiplier(type,registry.getSpecies('squirtle'))),id);
  assert.equal(actor(r.state).pokemon.learnedMoves[0].pp.remaining,2);
  if(status)assert(has(target(r.state),status),id);
  const miss=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[1]});assert(!miss.attack.hit);assert.equal(miss.amount,0);
  if(crit){const normal=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[crit-1],manualDamage:[Array(count).fill(2)]});assert(!normal.attack.critical);}
  if(status){const low=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[threshold-1],manualDamage:[Array(count).fill(2)]});assert(!has(target(low.state),status));}
 }
}
console.log('Catalog batch: 30 direct moves x four level bands, range, damage, PP, critical thresholds, status thresholds and misses PASS');
// Psyshock permits either INT or WIS and uses a ranged attack at its 30 ft range.
for(const [movePower,expectedBonus] of [['int',6],['wis',4]]){
 let s=fixture('psyshock');
 s=patch(s,'a',{abilityScores:{...scores,int:18,wis:14},position:{x:0,y:0,elevation:0}});
 s=patch(s,'b',{position:{x:30,y:0,elevation:0},modifiers:[{kind:'prone',expiresRound:10}]});
 s={...s,rules:{...s.rules,battlefield:'grid'}};
 const result=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:'psyshock',movePower,manualAttack:[19,19],manualDamage:[[2,3]]});
 assert.equal(battleMoveRange(registry,actor(s),'psyshock'),30);
 assert.equal(result.attack.roll.modifier,expectedBonus,'Psyshock '+movePower.toUpperCase()+' attack choice');
 assert.equal(result.attack.roll.condition,'disadvantage','Psyshock ranged attack against prone target beyond 5 ft');
 assert.equal(result.damage.rolls[0].expression.sides,6);
 assert.equal(result.amount,Math.floor(5+getMoveStats(1,{...scores,int:18,wis:14},registry.getMove('psyshock').movePower,registry.getSpecies('exeggcute').types,'psychic',movePower).damageBonus+getMoveStats(1,{...scores,int:18,wis:14},registry.getMove('psyshock').movePower,registry.getSpecies('exeggcute').types,'psychic',movePower).stab));
}
assert.throws(()=>useBattleMove(fixture('psyshock'),fixture('psyshock').version,registry,{actorId:'a',targetId:'b',moveId:'psyshock',movePower:'str',manualAttack:[20],manualDamage:[[2,3]]}),/Invalid Move Power selection/);
console.log('Psyshock INT/WIS choice, ranged attack at 30 ft, prone ranged disadvantage, damage and invalid choice PASS');
// Generated handbook rules: every reviewed entry executes against deterministic fixtures.
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');
const reviewedDirectMoves=require('../docs/implementation/reviewed-direct-moves.json');
const sourceMoves=require('../public/data/move_list.json');
for(const [name,review] of Object.entries(reviewedDirectMoves)){
 if(review.charge||review.ignoreAbilities||review.stormThrow||review.infestation||review.petalDance||review.binding||review.present||review.multi||review.highHpProficiency||review.statusOnly||review.requiresSleep||review.timedHit||review.flyingPress||review.targetMovePower||review.ppDamage||review.freezeDry||review.damageFormula||review.itemEffect&&!["steal","remove"].includes(review.itemEffect)||review.save||review.guaranteed||review.randomStatus||review.chain||review.stockpile||review.trap)continue;
 const id=name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),rule=compiledDirectMoves[id],source=sourceMoves.find(m=>m.name===name);
 assert(supported.has(id));assert(rule);assert.equal(rule.type,source.type.toLowerCase());assert.equal(rule.criticalThreshold,review.crit);
 const baseDice=review.noMoveBonus?/\d+d\d+(?=\s+\w+\s+damage)/i:/\d+d\d+(?=\s*\+\s*MOVE)/i;
 const expectedDice=[source.description.match(baseDice)[0],...(review.reconciledTiers??source.higher_levels.match(/\d+d\d+/g))];
 assert.deepEqual(rule.dice,expectedDice);
 for(const [i,level] of [1,5,10,17].entries()){
  const s=fixture(id,level),[count,sides]=expectedDice[i].split('d').map(Number);
  assert.equal(battleMoveRange(registry,actor(s),id),review.approach?.targetRange??(source.range.trim()==='Melee'?5+(review.approach?.distance??0):parseInt(source.range,10)));
  const stats=getMoveStats(level,scores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,rule.type);
  const natural=review.crit??20,faces=Array(count*2).fill(2),before=JSON.stringify(s);
  const hit=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[natural],manualDamage:[faces]});
  assert(hit.attack.critical,id);assert.equal(hit.damage.rolls[0].expression.sides,sides);assert.equal(hit.damage.rolls[0].rolls.length,count*2);
  assert.equal(hit.amount,Math.floor((count*4+(review.noMoveBonus?stats.stab:stats.damageBonus))*typeMultiplier(rule.type,registry.getSpecies('squirtle'))),id);
  assert.equal(actor(hit.state).pokemon.learnedMoves[0].pp.remaining,2);assert.equal(JSON.stringify(s),before);
  if(review.status){
   const threshold=level>=17?(review.threshold17??review.threshold):review.threshold;
   const face=Math.max(threshold,10),critical=face>=(review.crit??20);
   const proc=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[face],manualDamage:[Array(count*(critical?2:1)).fill(2)]});
   assert(has(target(proc.state),review.status),id+' effect');if(review.secondary)assert(has(target(proc.state),review.secondary),id+' secondary');
   if(threshold>1){const below=threshold-1,belowCritical=below>=(review.crit??20);
    const low=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[below],manualDamage:[Array(count*(belowCritical?2:1)).fill(2)]});
    assert(!has(target(low.state),review.status),id+' below threshold');}
  }
  const miss=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[1]});assert(!miss.attack.hit);assert.equal(miss.amount,0);
  if(review.crit){const normal=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[review.crit-1],manualDamage:[Array(count).fill(2)]});assert(!normal.attack.critical);}
 }
}
console.log('Handbook compiler: '+Object.values(compiledDirectMoves).filter(rule=>rule.dice.length&&!rule.damageFormula).length+' reviewed attacks x four level bands PASS');
// Conditional damage and recoil families: independent boundary expectations.
const conditionalCases=[
 ['brine','b',{currentHP:99},1,1,2],
 ['brine','b',{currentHP:100},1,1,1],
 ['facade','a',{nonvolatile:{kind:'paralyzed',appliedRound:1}},2,1,1],
 ['flail','a',{currentHP:100},1,1,1],
 ['flail','a',{currentHP:99},1,1,2],
 ['flail','a',{currentHP:20},1,1,3],
 ['flail','a',{currentHP:21},1,1,2],
 ['reversal','a',{currentHP:20},1,1,3],
 ['reversal','a',{currentHP:99},1,1,2],
 ['gyro-ball','b',{abilityScores:{...scores,dex:16}},2,1,1],
 ['gyro-ball','b',{abilityScores:{...scores,dex:14}},1,1,1],
 ['hex','b',{nonvolatile:{kind:'poisoned',appliedRound:1}},1,2,1],
 ['hex','b',{volatile:[{kind:'flinched',appliedRound:1}]},1,2,1],
 ['smelling-salts','b',{nonvolatile:{kind:'paralyzed',appliedRound:1}},2,1,1],
 ['smelling-salts','b',{nonvolatile:{kind:'poisoned',appliedRound:1}},1,1,1],
 ['venoshock','b',{nonvolatile:{kind:'poisoned',appliedRound:1}},2,1,1],
 ['water-spout','a',{currentHP:99},1,1,0.5],
 ['water-spout','a',{currentHP:100},1,1,1],
 ['wring-out','b',{currentHP:100},1,2,1],
 ['wring-out','b',{currentHP:99},1,1,1]
];
const boostedScores=Object.fromEntries(Object.keys(scores).map(k=>[k,14]));
for(const [id,who,change,diceFactor,moveFactor,totalFactor] of conditionalCases)for(const [i,level] of [1,5,10,17].entries()){
 let s=patch(fixture(id,level),'a',{abilityScores:boostedScores});s=patch(s,who,change);
 const rule=compiledDirectMoves[id],stats=getMoveStats(level,boostedScores,registry.getMove(id).movePower,registry.getSpecies('exeggcute').types,rule.type);
 const [count,sides]=rule.dice[i].split('d').map(Number),faces=Array(count*diceFactor).fill(1),before=JSON.stringify(s);
 const hit=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[19],manualDamage:[faces]});
 assert(hit.attack.hit,id);assert.equal(hit.damage.rolls[0].rolls.length,count*diceFactor,id);
 assert.equal(hit.damage.rolls[0].expression.modifier,stats.modifier*moveFactor+stats.stab,id);
 assert.equal(hit.damage.preTypeMultiplier??1,totalFactor,id);
 const expected=Math.floor(Math.floor((count*diceFactor+stats.modifier*moveFactor+stats.stab)*totalFactor)*typeMultiplier(rule.type,registry.getSpecies('squirtle')));
 assert.equal(hit.amount,expected,id);assert.equal(JSON.stringify(s),before);assert.equal(actor(hit.state).pokemon.learnedMoves[0].pp.remaining,2);
}
for(const id of ['brave-bird','double-edge','head-charge','take-down','wild-charge','wood-hammer'])for(const [i,level] of [1,5,10,17].entries()){
 const s=fixture(id,level),[count,sides]=compiledDirectMoves[id].dice[i].split('d').map(Number);
 const hit=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[20],manualDamage:[Array(count*2).fill(sides)]});
 assert.equal(hit.recoilDamage??0,Math.floor(hit.amount/4));assert.equal(actor(hit.state).currentHP,200-Math.floor(hit.amount/4));
 const miss=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[1]});assert.equal(actor(miss.state).currentHP,200);
}
const brineV={...gv2,combatants:gv2.combatants.map(c=>c.id==='egg'?{...c,modifiers:[],pokemon:{...c.pokemon,learnedMoves:[{moveId:'brine',pp:{kind:'limited',remaining:3}}]}}:{...c,currentHP:5,maximumHP:200,armorClass:10})};
const brineCmd={action:'attack',actorId:'egg',targetId:brineV.combatants.find(c=>c.id!=='egg').id,moveId:'brine'};
const brineResult=apply(brineV,brineCmd,[19,4]);assert.equal(brineResult.result.events.attackBreakdown.damage.preTypeMultiplier,2);
assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(JSON.stringify(brineV)),brineCmd,[19,4]))),JSON.parse(JSON.stringify(brineResult)));
console.log('Conditional damage: 20 boundary cases x four levels, six recoil attacks x four levels, evidence and V2 replay PASS');
// Next-attack families: one-use consumption, target-specific charges and source expiry.
const {nextAttackSources}=require('../src/engine/core/next-attack-effects.ts');
const withMove=(s,id,moveId)=>{const c=s.combatants.find(x=>x.id===id);return patch(s,id,{pokemon:{...c.pokemon,learnedMoves:[{moveId,pp:{kind:'limited',remaining:3}}]}})};
const freshAction=s=>({...s,turn:{...s.turn,resources:{actionAvailable:true,bonusActionAvailable:true}}});
const countMods=(p,kind)=>p.modifiers?.filter(m=>m.kind===kind).length??0;
for(const id of ['earth-power','energy-ball','flash-cannon','focus-blast','metal-claw','meteor-mash','moonblast','muddy-water'])for(const [i,level] of [1,5,10,17].entries()){
 const s=fixture(id,level),rule=compiledDirectMoves[id],[count,sides]=rule.dice[i].split('d').map(Number);
 const hit=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[rule.nextThreshold],manualDamage:[Array(count).fill(2)]});
 const who=rule.nextRoll==='next-attack-bonus'||rule.nextRoll==='next-attack-advantage'?'a':'b';
 assert.equal(countMods(who==='a'?actor(hit.state):target(hit.state),rule.nextRoll),1,id);
 const low=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[rule.nextThreshold-1],manualDamage:[Array(count).fill(2)]});
 assert.equal(countMods(who==='a'?actor(low.state):target(low.state),rule.nextRoll),0,id);
 let next=freshAction(withMove(hit.state,'a','tackle'));
 if(rule.nextRoll==='next-attack-disadvantage'){
  next=turnB(next);
  const r=useBattleMove(next,next.version,registry,{actorId:'b',targetId:'a',moveId:'tackle',manualAttack:[1,19]});
  assert.equal(r.attack.roll.condition,'disadvantage');assert(!r.attack.hit);assert.equal(countMods(target(r.state),rule.nextRoll),0);
 }else{
  const faces=rule.nextRoll==='next-attack-bonus'?[1]:[1,1];
  const r=useBattleMove(next,next.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:faces});
  assert(!r.attack.hit);assert.equal(r.attack.roll.condition,rule.nextRoll==='next-attack-bonus'?'normal':'advantage');
  if(rule.nextRoll==='next-attack-bonus')assert.equal(r.attack.roll.modifier,getMoveStats(level,scores,registry.getMove('tackle').movePower,registry.getSpecies('exeggcute').types,'normal').attackBonus+1);
  assert.equal(countMods(who==='a'?actor(r.state):target(r.state),rule.nextRoll),0,id);
 }
}
for(const [id,ability] of [['fake-tears','wis'],['metal-sound','con']]){
 const s=fixture(id),fail=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[1]});
 assert(!fail.save.success);assert.equal(fail.save.ability,ability);assert.equal(countMods(target(fail.state),id),1);
 const pass=useBattleMove(s,s.version,registry,{actorId:'a',targetId:'b',moveId:id,manualAttack:[20]});assert(pass.save.success);assert.equal(countMods(target(pass.state),id),0);
 let next=freshAction(withMove(fail.state,'a','tackle'));next={...next,turn:{...next.turn,round:2}};
 const hit=useBattleMove(next,next.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[10],manualDamage:[[1]]});assert.equal(hit.attack.roll.modifier,7);
 const bEnd=resolveBattleTurnEnd(digitalize(next),['b'],{},registry);assert.equal(countMods(target(bEnd),id),1);
 const aEnd=resolveBattleTurnEnd(digitalize(next),['a'],{},registry);assert.equal(countMods(target(aEnd),id),0);
}
let ss=fixture('sweet-scent');const scented=useBattleMove(ss,ss.version,registry,{actorId:'a',targetId:'b',moveId:'sweet-scent',manualAttack:[1]});
assert.equal(scented.save.ability,'cha');assert(!scented.save.success);assert.equal(actor(scented.state).modifiers.find(m=>m.kind==='sweet-scent').amount,2);
assert.equal(nextAttackSources(actor(scented.state),{...target(scented.state),id:'c'}).advantage.length,0);
ss=withMove(scented.state,'a','tackle');
for(const left of [1,0]){
 ss=freshAction(ss);const r=useBattleMove(ss,ss.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[1,1]});
 assert.equal(r.attack.roll.condition,'advantage');ss=r.state;assert.equal(actor(ss).modifiers?.find(m=>m.kind==='sweet-scent')?.amount??0,left);
}
ss=freshAction(ss);assert.equal(useBattleMove(ss,ss.version,registry,{actorId:'a',targetId:'b',moveId:'tackle',manualAttack:[1]}).attack.roll.condition,'normal');
const ssV={...gv2,combatants:gv2.combatants.map(c=>c.id==='egg'?{...c,modifiers:[],pokemon:{...c.pokemon,learnedMoves:[{moveId:'sweet-scent',pp:{kind:'limited',remaining:3}}]}}:c)};
const ssCmd={action:'attack',actorId:'egg',targetId:ssV.combatants.find(c=>c.id!=='egg').id,moveId:'sweet-scent'};
const ssResult=apply(ssV,ssCmd,[1]);assert.equal(ssResult.result.state.combatants.find(c=>c.id==='egg').modifiers.find(m=>m.kind==='sweet-scent').amount,2);
assert.deepEqual(JSON.parse(JSON.stringify(apply(JSON.parse(JSON.stringify(ssV)),ssCmd,[1]))),JSON.parse(JSON.stringify(ssResult)));
console.log('Next-roll effects: eight attacks x four levels, +5 source-turn expiry, Sweet Scent two target-specific charges, V2 replay PASS');
const starters=eligibleStoryStarters(registry),learnable=s=>registry.getLearnableMoves(s.id,s.baseLevel).filter(m=>m.kind==='defined').map(m=>m.move.id),baseline=new Set(['pound','peck','wing-attack','cut','scratch','tackle','vine-whip','water-gun','ember','growl','leer','tail-whip','struggle']);
const coverage=set=>({automated:registry.moves.filter(m=>set.has(m.id)).length,starterWithNativeMove:starters.filter(s=>learnable(s).some(m=>set.has(m))).length,starterFullyAutomated:starters.filter(s=>learnable(s).length&&learnable(s).every(m=>set.has(m))).length,starterMoves:[...new Set(starters.flatMap(learnable))].filter(m=>set.has(m)).length});
const allStarterMoves=new Set(starters.flatMap(learnable));
for(const id of supported)assert(registry.getMove(id),'Executable move missing from catalog: '+id);
const audit={catalog:registry.moves.length,unavailable:registry.unavailableMoves.map(x=>x.id),eligibleStarters:starters.length,distinctStarterMoves:allStarterMoves.size,baseline:coverage(baseline),current:coverage(supported),pending:registry.moves.filter(m=>!supported.has(m.id)).map(m=>({id:m.id,name:m.name,timing:m.timing,range:m.range,duration:m.duration,starterMove:allStarterMoves.has(m.id)}))};
if(process.argv.includes('--audit'))fs.writeFileSync('docs/implementation/move-automation-audit.json',JSON.stringify(audit,null,2)+'\n');
console.log('Move coverage PASS',JSON.stringify({...audit,pending:audit.pending.length}));
