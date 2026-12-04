const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {moveEffectiveness}=require('../src/engine/core/immunity-effects.ts');
const {effectiveSpeed}=require('../src/engine/core/defensive-effects.ts');
const p=(s,id)=>s.combatants.find(c=>c.id===id);
const end=(s,id)=>command(s,{action:'end-turn',actorId:id},{policy:'max'}).result.state;
const use=(s,moveId,faces,targetId='b')=>command(s,{action:'attack',actorId:'a',targetId,moveId},{faces,policy:'min'});
for(const [i,level] of [1,5,10,17].entries()){
 const dice=['3d8','5d6','4d12','8d8'][i].split('d').map(Number),faces=[18,...Array(dice[0]).fill(2)];
 const s=create({a:{species:'rattata',level,moves:['crush-grip']},b:{species:'squirtle',hp:101}});
 const hit=use(s,'crush-grip',faces).result.state;
 const low=use(create({a:{species:'rattata',level,moves:['crush-grip']},b:{species:'squirtle',hp:100}}),'crush-grip',faces).result.state;
 const {getProficiencyBonus}=require('../src/engine/core/progression.ts');
 assert.equal(101-p(hit,'b').currentHP,100-p(low,'b').currentHP+getProficiencyBonus(level));
 assert(p(hit,'b').modifiers.some(m=>m.kind==='grapple'&&m.sourceId==='a'));
 assert.equal(effectiveSpeed(p(hit,'b')),0);
 assert(!p(use(s,'crush-grip',[1]).result.state,'b').modifiers?.some(m=>m.kind==='grapple'));
 const rs=create({a:{species:'pidgey',level,hp:40,moves:['roost']},b:{species:'squirtle'}});
 const factor=s=>moveEffectiveness(s,p(s,'b'),p(s,'a'),'ground',registry.getSpecies('pidgey'),registry);
 assert.equal(factor(rs),0);
 const n=[2,3,5,8][i],healed=use(rs,'roost',Array(n).fill(6),'a').result.state;
 assert.equal(p(healed,'a').currentHP,40+n*6);assert.equal(factor(healed),1);
 assert.equal(factor(end(end(healed,'a'),'b')),0);
}
console.log('Crush Grip and Roost: four tiers, HP threshold, grapple, healing and immunity expiry PASS');

const f=()=>create({a:{species:'rattata',moves:['fire-lash','tackle']},b:{species:'squirtle',hp:200}});
let lash=f();for(let i=0;i<6;i++){
 lash=use(lash,'fire-lash',[18,1,1,1]).result.state;
 assert.equal(p(lash,'b').modifiers.filter(m=>m.kind==='fire-lash').length,Math.min(5,i+1));
 lash=end(end(lash,'a'),'b');
}
assert.equal(use(lash,'tackle',[18,4]).result.events.attackBreakdown.accuracy.modifier,7);
assert(!p(use(f(),'fire-lash',[18,1,1,20]).result.state,'b').modifiers?.some(m=>m.kind==='fire-lash'));
for(const [level,count,sides] of [[1,5,6],[5,4,10],[10,6,10],[17,8,12]]){
 for(const [hp,save,expected] of [[100,1,count*2],[100,20,count],[99,1,count],[99,20,Math.floor(count/2)]]){
  const s=create({a:{species:'exeggcute',level,hp,moves:['self-destruct']},b:{species:'rattata'}});
  const r=use(s,'self-destruct',[save,...Array(count).fill(2)],'a').result.state;
  assert.equal(p(r,'a').currentHP,0);assert.equal(p(r,'b').currentHP,200-expected);assert.equal(r.status,'completed');
 }
}
console.log('Fire Lash and Self-Destruct: save rider cap, expiry scope, HP boundary, scaled damage and self-faint PASS');
