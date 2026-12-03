const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {attackDamageBonus,hasPlusMinus}=require('../src/engine/core/ability-effects.ts');
const {gearUpActive,concentrationAdvantage,concentrating,normalizeConcentration}=require('../src/engine/core/concentration.ts');
const {effectiveAC}=require('../src/engine/core/defensive-effects.ts');
const p=(s,id)=>s.combatants.find(x=>x.id===id);
const mod=(s,id,k)=>p(s,id).modifiers?.find(m=>m.kind===k);
const at=(x,y=0)=>({x,y,elevation:0});
const use=(s,moveId,actorId,targetId,faces=[],extra={})=>command(s,{action:'attack',actorId,targetId,moveId,...extra},{faces});
const end=(s,actorId,faces=[])=>command(s,{action:'end-turn',actorId},{faces}).result.state;
const ready=(moveId,species,ability,level=1,extra={})=>create({a:{species:'rattata',level,moves:[moveId]},b:{species,ability,...extra},rules:{abilities:true}});
for(const [tier,level] of [1,5,10,17].entries()){
 for(const [species,ability] of [['shellder','shell-armor'],['kabuto','battle-armor']]){
  const s=ready('storm-throw',species,ability,level);
  const count=[2,3,4,7][tier],dice=Array(count).fill(4);
  const hit=use(s,'storm-throw','a','b',[18,...dice]);const critical=use(s,'storm-throw','a','b',[20,...dice]);
  const ordinary=use({...s,rules:{...s.rules,abilities:false}},'storm-throw','a','b',[18,...dice]);
  const mult=species==='kabuto'?2:1;
  assert.equal(p(hit.result.state,'b').currentHP,200-count*4*mult/2);
  assert.equal(p(critical.result.state,'b').currentHP,p(hit.result.state,'b').currentHP);
  assert.equal(p(ordinary.result.state,'b').currentHP,200-count*4*mult);
  assert.equal(p(use(s,'storm-throw','a','b',[1]).result.state,'b').currentHP,200);
 }
}
const normal=ready('tackle','shellder','shell-armor');
assert.equal(p(use(normal,'tackle','a','b',[20,4]).result.state,'b').currentHP,196);
const suppressed=ready('tackle','shellder','shell-armor',1,{modifiers:[{kind:'ability-suppression',expiresRound:10,expiresOnTurn:true}]});
assert.equal(p(use(suppressed,'tackle','a','b',[20,4,4]).result.state,'b').currentHP,192);
const linked=create({a:{species:'plusle',ability:'plus',moves:['tackle','gear-up','magnetic-flux']},b:{species:'rattata'},extra:[{id:'c',side:0,spec:{species:'minun',ability:'minus',moves:['tackle'],position:at(5,5)}},{id:'d',side:1,spec:{species:'plusle',ability:'plus',position:at(15,0)}},{id:'e',side:0,spec:{species:'klink',ability:'plus',position:at(40,0)}}],initiative:[20,19,2,3,1],rules:{abilities:true}});
assert.equal(attackDamageBonus(linked,p(linked,'a'),registry),2);
const without={...linked,combatants:linked.combatants.map(x=>['c','e'].includes(x.id)?{...x,currentHP:0}:x)};
assert.equal(attackDamageBonus(without,p(without,'a'),registry),0);
assert.equal(p(use(linked,'tackle','a','b',[6,4]).result.state,'b').currentHP,194);
const geared=use(linked,'gear-up','a','a').result.state;
assert(concentrating(p(geared,'a'),'gear-up'));assert(gearUpActive(p(geared,'a'),geared,registry));assert(gearUpActive(p(geared,'c'),geared,registry));assert(!gearUpActive(p(geared,'d'),geared,registry));assert(!gearUpActive(p(geared,'e'),geared,registry));
let turn=end(end(end(end(end(geared,'a'),'b'),'d'),'c'),'e');
const advantaged=use(turn,'tackle','a','b',[1,18,4]);assert.equal(p(advantaged.result.state,'b').currentHP,194);
const canceled=command(turn,{action:'end-concentration',actorId:'a'}).result.state;assert(!gearUpActive(p(canceled,'c'),canceled,registry));
const flux=use(linked,'magnetic-flux','a','a').result.state;
for(const id of ['a','c','d','e']){assert.equal(effectiveAC(p(flux,id),flux),12);assert(concentrationAdvantage(p(flux,id),'save').includes('Magnetic Flux'));}
assert.equal(effectiveAC(p(flux,'b'),flux),10);
const suppress={...flux,combatants:flux.combatants.map(x=>x.id==='c'?{...x,modifiers:[...x.modifiers,{kind:'ability-suppression',expiresRound:10,expiresOnTurn:true}]}:x)};
assert.equal(effectiveAC(p(suppress,'c'),suppress),10);assert(!concentrationAdvantage(p(suppress,'c'),'save').includes('Magnetic Flux'));
turn=end(end(end(end(end(flux,'a'),'b'),'d'),'c'),'e');
for(const id of ['a','c','d','e'])assert(!mod(turn,id,'magnetic-flux'));
const later=create({a:{species:'plusle',ability:'plus',moves:['magnetic-flux']},b:{species:'minun',ability:'minus'},rules:{abilities:true},initiative:[1,20]});
const laterTurn=end(later,'b'),late=use(laterTurn,'magnetic-flux','a','a').result.state;
const beforeSource=end(late,'a');assert.equal(effectiveAC(p(beforeSource,'b'),beforeSource),12);assert(!mod(end(beforeSource,'b'),'b','magnetic-flux'));
const disabled=use({...linked,rules:{...linked.rules,abilities:false}},'gear-up','a','a').result.state;assert(!gearUpActive(p(disabled,'a'),disabled,registry));
console.log('Storm Throw, Gear Up, Magnetic Flux: four tiers, critical immunity, Plus/Minus bonus, range, concentration, suppression and source-turn expiry PASS');
