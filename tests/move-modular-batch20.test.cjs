const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {getMovePlan}=require('../src/engine/core/moves/MoveManager.ts');
const {effectiveSpeed,effectiveAC}=require('../src/engine/core/defensive-effects.ts');
const {statusRestrictions,statusDisadvantages}=require('../src/engine/core/status-rules.ts');
const {evaluateAbility}=require('../src/engine/core/ability-effects.ts');
const {concentrating}=require('../src/engine/core/concentration.ts');
const p=(s,id)=>s.combatants.find(c=>c.id===id);
const mod=(s,id,k)=>p(s,id).modifiers?.find(m=>m.kind===k);
const attack=(moveId,actorId='a',targetId='b')=>({action:'attack',actorId,targetId,moveId});
const ready=(id,a={},b={},extra={})=>create({a:{species:'rattata',moves:[id],...a},b:{species:'rattata',...b},...extra});
const run=(s,id,faces,actorId='a',targetId='b')=>command(s,attack(id,actorId,targetId),{faces,policy:'min'});
const end=(s,id)=>command(s,{action:'end-turn',actorId:id},{policy:'max'}).result.state;
const round=s=>end(end(s,'a'),'b');
const hit=(s,id,face=18)=>run(s,id,[face], 'a','b');
const damage=r=>r.result.events.attackBreakdown.damage.final;
const dice=(r,face)=>{const [n,d]=r.split('d').map(Number);return Array(n).fill(face??d)};
const raw=require('../public/data/move_list.json');
const direct=['hammer-arm','ice-hammer','close-combat','shadow-ball','mist-ball','mystical-fire','mud-shot','crush-claw','flame-charge','fell-stinger','trump-card','foul-play','poison-fang','acid-spray','core-enforcer','freeze-dry'];
for(const id of direct){
 const rule=getMovePlan(id).handler,source=raw.find(x=>x.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')===id);
 assert(rule, id);assert(source,id);
 const base=source.description.match(/(\d+d\d+)\s*\+\s*MOVE\s+\w+\s+damage/i)[1];
 const tiers=[base,...source.higher_levels.match(/\d+d\d+/g)];assert.deepEqual(rule.dice,tiers,id);
 for(const [i,level] of [1,5,10,17].entries()){
  const s=ready(id,{level},{species:'squirtle',hp:200});
  const r=run(s,id,[18,...dice(tiers[i],2)]);
  assert(r.result.events.attackBreakdown.accuracy.hit,id);
  const miss=run(s,id,[1]);assert(!miss.result.events.attackBreakdown.accuracy.hit,id);
  assert.equal(p(miss.result.state,'b').currentHP,200,id);
 }
}
for(const id of ['hammer-arm','ice-hammer']){
 const s=ready(id,{speed:{walking:30},moves:[id,'tackle']});
 const r=run(s,id,[1]).result.state;
 assert.equal(effectiveSpeed(p(r,'a')),15);assert(statusDisadvantages(p(r,'a'),'save','dex').length);
 assert(!statusDisadvantages(p(r,'a'),'save','con').length);assert(!mod(round(r),'a','hammer-slow'));
}
const odd=run(ready('hammer-arm',{speed:{walking:25}}),'hammer-arm',[1]).result.state;assert.equal(effectiveSpeed(p(odd,'a')),12);
const close=run(ready('close-combat',{}, {moves:['tackle']}),'close-combat',[1]).result.state;
const incoming=run(end(close,'a'),'tackle',[1,18,4],'b','a');
assert.equal(incoming.result.events.attackBreakdown.accuracy.condition,'advantage');
assert(!mod(end(incoming.result.state,'b'),'a','close-combat'));
for(const [id,kind,face] of [['shadow-ball','shadow-ball',18],['mist-ball','attack-disadvantage',11],['mystical-fire','attack-disadvantage',18],['mud-shot','mud-shot',16]]){
 const s=ready(id,{},{moves:['tackle']});const r=hit(s,id,face).result.state;assert(mod(r,'b',kind),id);
 const turn=end(r,'a');if(kind==='mud-shot')assert.equal(effectiveSpeed(p(turn,'b')),0);else if(kind==='attack-disadvantage')assert(statusDisadvantages(p(turn,'b'),'attack').length);
 else{const counter=run(turn,'tackle',[18,4],'b','a');assert.equal(counter.result.events.attackBreakdown.accuracy.modifier,0);}
 assert(!mod(end(turn,'b'),'b',kind));
 if(['mist-ball','mud-shot'].includes(id)){const below=hit(s,id,face-1).result.state;assert(!mod(below,'b',kind));}
}
const claw=ready('crush-claw',{moves:['crush-claw','tackle']},{species:'squirtle'});
const clawed=hit(claw,'crush-claw',15).result.state;assert(mod(clawed,'a','crush-claw'));
const clawTurn=round(clawed);const follow=run(clawTurn,'tackle',[18,4]);assert.equal(follow.result.events.attackBreakdown.accuracy.modifier,3);assert(!mod(follow.result.state,'a','crush-claw'));
const flame=ready('flame-charge',{speed:{walking:30}},{hp:200});
let flameState=flame;for(let i=0;i<7;i++){flameState=hit(flameState,'flame-charge').result.state;assert.equal(effectiveSpeed(p(flameState,'a')),30+Math.min(30,5*(i+1)));flameState=round(flameState);}
const asleep={kind:'asleep',sourceId:'b',appliedRound:1,remainingRounds:3};
const {normalizeConcentration}=require('../src/engine/core/concentration.ts');
assert(!mod(normalizeConcentration({...flameState,combatants:flameState.combatants.map(c=>c.id==='a'?{...c,volatile:[asleep]}:c)}),'a','flame-charge'));
const fell=ready('fell-stinger',{moves:['fell-stinger','tackle'],scores:{str:16}},{hp:1},{extra:[{id:'c',side:1,spec:{position:{x:0,y:5,elevation:0}}}],initiative:[20,10,1]});
const ko=run(fell,'fell-stinger',[18,8]).result.state;assert(mod(ko,'a','fell-stinger'));
const next=end(end(ko,'a'),'c');const buffed=run(next,'tackle',[18,4],'a','c');assert.equal(buffed.result.events.attackBreakdown.accuracy.modifier,8);assert(damage(buffed)>=10);assert(!mod(end(buffed.result.state,'a'),'a','fell-stinger'));
for(const [remaining,extra] of [[5,0],[3,6],[1,12]]){
 const s=ready('trump-card',{moves:[{id:'trump-card',pp:remaining}],scores:{str:16}});
 assert.equal(damage(run(s,'trump-card',[18,6])),9+extra);
}
const foul=ready('foul-play',{scores:{str:16}},{scores:{str:20}});
const foulHit=run(foul,'foul-play',[18,8,8]);assert.equal(damage(foulHit),21);assert.equal(foulHit.result.events.attackBreakdown.accuracy.modifier,5);
const poison=ready('poison-fang');const poisoned=run(poison,'poison-fang',[18,8,1]).result.state;
assert.equal(p(poisoned,'b').nonvolatile?.poisonDamageMultiplier,2);
assert(!p(run(poison,'poison-fang',[18,8,20]).result.state,'b').nonvolatile);
let acid=ready('acid-spray');for(let i=0;i<4;i++){acid=run(acid,'acid-spray',[18,1,1]).result.state;assert.equal(effectiveAC(p(acid,'b')),10-Math.min(3,i+1));acid=round(acid);}
const abilityRules={rules:{abilities:true}};
for(const id of ['core-enforcer','gastro-acid']){
 const s=ready(id,{}, {species:'charmander',ability:'blaze',hp:20},abilityRules);
 const r=run(s,id,id==='gastro-acid'?[18]:[18,1,1,1,1,1]);
 assert(mod(r.result.state,'b','ability-suppression'),id);
 const b=p(r.result.state,'b');assert.deepEqual(evaluateAbility({state:r.result.state,owner:b,hook:'before-attack',damageType:'fire'},registry),[]);
 if(id==='gastro-acid'){assert.equal(b.currentHP,20);assert.equal(r.rolls.length,1);}
 else assert(!mod(run(s,id,[18,1,1,1,1,20]).result.state,'b','ability-suppression'));
}
for(const [species,mult] of [['squirtle',2],['dewgong',1],['rattata',1]]){
 const s=ready('freeze-dry',{}, {species});assert.equal(damage(run(s,'freeze-dry',[18,10])),10*mult);
}
const nature=ready('natures-madness',{}, {hp:101,tempHP:5});const lost=run(nature,'natures-madness',[1]).result.state;assert.equal(p(lost,'b').currentHP,51);assert.equal(p(lost,'b').temporaryHP,5);
assert.equal(p(run(nature,'natures-madness',[20]).result.state,'b').currentHP,101);
assert.equal(run(ready('natures-madness',{}, {hp:1}),'natures-madness',[1]).result.state.status,'completed');
const cotton=ready('cotton-spore',{}, {speed:{walking:10,climbing:10}});
const cottoned=run(cotton,'cotton-spore',[1]).result.state;
assert.equal(effectiveSpeed(p(cottoned,'b')),0);assert(statusRestrictions(p(cottoned,'b')).restrained);
assert(!mod(run(cotton,'cotton-spore',[20]).result.state,'b','cotton-spore'));
const spot=ready('spotlight',{moves:['spotlight','tackle']});
const lit=run(spot,'spotlight',[1]).result.state;assert(concentrating(p(lit,'a'),'spotlight'));
const attackLit=run(round(lit),'tackle',[1,18,4]);assert.equal(attackLit.result.events.attackBreakdown.accuracy.condition,'advantage');
assert(!concentrating(p(run(spot,'spotlight',[20]).result.state,'a'),'spotlight'));
console.log('Twenty-move focused tests: damage tiers, hit/miss, timed effects, ability suppression, saves, PP and replay PASS');
