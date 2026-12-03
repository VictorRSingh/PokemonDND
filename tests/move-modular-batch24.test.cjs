const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {areaMoves}=require('../src/engine/core/area-moves.ts');
const {getMovePlan}=require('../src/engine/core/moves/MoveManager.ts');
const {effectiveAC,effectiveSpeed}=require('../src/engine/core/defensive-effects.ts');
const {concentrating,cancelConcentration,linkedSaveAdvantage}=require('../src/engine/core/concentration.ts');
const {statusDisadvantages}=require('../src/engine/core/status-rules.ts');
const p=(s,id)=>s.combatants.find(c=>c.id===id);
const mod=(s,id,k)=>p(s,id).modifiers?.find(m=>m.kind===k);
const end=(s,id)=>command(s,{action:'end-turn',actorId:id},{policy:'max'}).result.state;
const round=s=>end(end(s,'a'),'b');
const attack=(s,moveId,faces=[],actorId='a',targetId='b')=>command(s,{action:'attack',actorId,targetId,moveId,...(areaMoves[moveId]?.pointRange!==undefined?{areaPoint:p(s,targetId==='a'?'b':targetId).position}:{})},{faces,policy:'min'});
const ready=(id,a={},b={},extra={})=>create({a:{species:'rattata',moves:[id],...a},b:{species:'rattata',...b},...extra});
const area=(s,id,faces=[])=>attack(s,id,faces,'a','a');
const pp=(s,id,m)=>p(s,id).pokemon.learnedMoves.find(x=>x.moveId===m).pp.remaining;
const raw=require('../public/data/move_list.json');
const ids=['clanging-scales','eruption','luster-purge','seed-flare','tri-attack','flash','screech','tearful-look','eerie-impulse','light-of-ruin','disarming-voice','shock-wave','moongeist-beam','leaf-storm'];
for(const id of ids){
 const rule=areaMoves[id],source=raw.find(x=>x.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')===id);
 assert(rule&&source,id);assert.equal(getMovePlan(id).kind,'area');
 if(rule.dice)assert.deepEqual(rule.dice,[source.description.match(/(\d+d\d+)\s*\+\s*MOVE\s+\w+\s+damage/i)[1],...source.higher_levels.match(/\d+d\d+/g)],id);
 for(const level of [1,5,10,17]){
  const s=ready(id,{level},{hp:200});
  const r=area(s,id,[]);
  assert.equal(pp(r.result.state,'a',id),registry.getMove(id).pp.maximum-1,id);
  assert.equal(r.result.state.turn.resources.actionAvailable,false,id);
  if(rule.dice&&id!=='moongeist-beam')assert(p(r.result.state,'b').currentHP<200,id);
  if(rule.automatic)assert(!r.rolls.some(x=>String(x.label).includes('save')),id);
 }
}
const scales=area(ready('clanging-scales'),'clanging-scales',[1,1,1,1]).result.state;
assert.equal(effectiveAC(p(scales,'b')),9);
const saved=area(ready('clanging-scales'),'clanging-scales',[20]).result.state;
assert(!mod(saved,'b','clanging-scales'));
const full=ready('eruption',{species:'charmander',level:10});
const hurt=ready('eruption',{species:'charmander',level:10,hp:199});
const e1=area(full,'eruption',[1,1,1,1]).result.state,e2=area(hurt,'eruption',[1,1,1,1]).result.state;
assert(p(e1,'b').currentHP<p(e2,'b').currentHP);
for(const id of ['luster-purge','seed-flare']){
 const s=ready(id,{moves:[id,'tackle']});
 const r=area(s,id,[1]).result.state;assert(mod(r,'b','area-exposed'));
 const following=round(r);assert(mod(following,'b','area-exposed'));
 const hit=attack(following,'tackle',[1,18,4]);
 assert.equal(hit.result.events.attackBreakdown.accuracy.condition,'advantage');
 assert(!mod(end(hit.result.state,'a'),'b','area-exposed'));
 assert(!mod(area(s,id,[20]).result.state,'b','area-exposed'));
}
for(const [face,kind] of [[1,'burned'],[2,'frozen'],[3,'paralyzed']]){
 const s=ready('tri-attack');const r=area(s,'tri-attack',[1,2,2,4,face]);
 assert.equal(p(r.result.state,'b').nonvolatile?.kind,kind);
}
const flash=area(ready('flash',{}, {moves:['tackle']}),'flash',[1]).result.state;
assert(statusDisadvantages(p(flash,'b'),'attack').includes('Blinded'));
assert(!mod(end(end(flash,'a'),'b'),'b','flash-blind'));
for(const id of ['screech','tearful-look']){
 let s=ready(id,{moves:[id,'tackle']},{moves:['tackle']});
 for(let i=0;i<6;i++){s=area(s,id,[1]).result.state;assert.equal(p(s,'b').modifiers.filter(m=>m.kind===id).length,Math.min(5,i+1));s=round(s);}
 if(id==='screech'){const hit=attack(s,'tackle',[18,4]);assert.equal(hit.result.events.attackBreakdown.accuracy.modifier,7);}
 else{const hit=attack(end(s,'a'),'tackle',[18,4],'b','a');assert.equal(hit.result.events.attackBreakdown.accuracy.modifier,-3);}
}
let eerie=area(ready('eerie-impulse'),'eerie-impulse',[1,4]).result.state;
assert.equal(p(eerie,'b').volatile[0].remainingRounds,4);
for(let i=3;i>=0;i--){eerie=round(eerie);assert.equal(p(eerie,'b').volatile.find(m=>m.kind==='flinched')?.remainingRounds??0,i);}
const light=area(ready('light-of-ruin'),'light-of-ruin',[1,10,10]).result.state;
assert.equal(p(light,'a').currentHP,190);assert.equal(p(light,'b').currentHP,180);
for(const id of ['disarming-voice','shock-wave']){
 const r=area(ready(id),id,[4]);assert.equal(r.rolls.length,1);assert.equal(p(r.result.state,'b').currentHP,196);
}
const moon=area(ready('moongeist-beam',{}, {species:'charmander'}),'moongeist-beam',[1,2,2,2,2,2]);
assert.equal(p(moon.result.state,'b').currentHP,190);
const leaf=ready('leaf-storm',{moves:['leaf-storm','tackle']},{position:{x:5,y:0,elevation:0}});
const leafed=area(leaf,'leaf-storm',[1,1,1,1,1,1,1]).result.state;
assert(mod(leafed,'a','leaf-storm'));
const leafFollow=attack(round(leafed),'tackle',[18,6]);
assert.equal(leafFollow.result.events.attackBreakdown.damage.final,3);assert(!mod(leafFollow.result.state,'a','leaf-storm'));
const impression=ready('first-impression');
const imp=attack(impression,'first-impression',[18,2,2]).result.state;
assert(imp.turn.resources.actionAvailable&&!imp.turn.resources.bonusActionAvailable);
assert.throws(()=>attack(round(imp),'first-impression',[18,2,2]),/first turn/);
const laser=ready('laser-focus',{moves:['laser-focus','tackle']},{ac:30});
const focused=attack(laser,'laser-focus',[],'a','a').result.state;
assert(concentrating(p(focused,'a'),'laser-focus'));
const critical=attack(round(focused),'tackle',[1,4,4]);
assert(critical.result.events.attackBreakdown.accuracy.critical);assert(!concentrating(p(critical.result.state,'a'),'laser-focus'));
const flatter=ready('flatter',{}, {moves:['tackle']});
const flattered=attack(flatter,'flatter').result.state;
assert(p(flattered,'b').volatile.find(m=>m.kind==='confused').doubleAttackProficiency);
const flatteredAttack=attack(end(flattered,'a'),'tackle',[11,18,4],'b','a');
assert.equal(flatteredAttack.result.events.attackBreakdown.accuracy.modifier,4);
const nice=ready('play-nice',{}, {moves:['tackle','growl']});
const niceState=attack(nice,'play-nice',[1]).result.state;
assert(linkedSaveAdvantage(p(niceState,'a'),p(niceState,'b')).includes('Play Nice'));
assert(statusDisadvantages(p(niceState,'b'),'attack').length);
assert(!mod(round(niceState),'b','play-nice'));
const snarl=ready('snarl',{}, {moves:['tackle']});
const snarled=attack(snarl,'snarl',[1,8]).result.state;
assert.equal(p(snarled,'b').currentHP,192);
const counter=attack(end(snarled,'a'),'tackle',[1,18],'b','a');
assert.equal(counter.result.events.attackBreakdown.accuracy.condition,'disadvantage');assert(!mod(counter.result.state,'b','snarl'));
const savedSnarl=attack(snarl,'snarl',[20]);assert.equal(savedSnarl.rolls.length,1);assert.equal(p(savedSnarl.result.state,'b').currentHP,200);
const rise=ready('magnet-rise',{}, {moves:['mud-slap']});
const risen=attack(rise,'magnet-rise',[],'a','a').result.state;assert(concentrating(p(risen,'a'),'magnet-rise'));
const ground=attack(end(risen,'a'),'mud-slap',[18,4],'b','a');assert.equal(p(ground.result.state,'a').currentHP,200);
for(const id of ['guard-split','guard-swap','speed-swap']){
 const s=ready(id,{ac:10,speed:{walking:30}},{ac:18,speed:{walking:10}});
 const r=attack(s,id,[1]).result.state;
 assert(concentrating(p(r,'a'),id));
 if(id==='guard-split'){assert.equal(effectiveAC(p(r,'a')),14);assert.equal(effectiveAC(p(r,'b')),18);}
 if(id==='guard-swap'){assert.equal(effectiveAC(p(r,'a')),18);assert.equal(effectiveAC(p(r,'b')),10);}
 if(id==='speed-swap'){assert.equal(effectiveSpeed(p(r,'a')),10);assert.equal(effectiveSpeed(p(r,'b')),30);}
 const ended=command(r,{action:'end-concentration',actorId:'a'}).result.state;
 assert.equal(effectiveAC(p(ended,'a')),10);assert.equal(effectiveAC(p(ended,'b')),18);
 assert.equal(effectiveSpeed(p(ended,'a')),30);assert.equal(effectiveSpeed(p(ended,'b')),10);
}
const sun=ready('sunsteel-strike',{}, {species:'snorlax',ability:'thick-fat'}, {rules:{abilities:true}});
assert(attack(sun,'sunsteel-strike',[18,2,2,2,2,2]).result.events.attackBreakdown.accuracy.hit);
console.log('24-move focused checks: geometry, scaling, duration, source-linked effects, saves, criticals, PP and replay PASS');
