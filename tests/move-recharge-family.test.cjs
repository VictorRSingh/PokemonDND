const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {compiledAreaMoves}=require('../src/engine/core/compiled-area-moves.ts');
const {compiledDirectMoves}=require('../src/engine/core/compiled-direct-moves.ts');

const current=s=>s.initiative[s.turn.slotIndex].combatantIds[0];
const advance=s=>command(command(s,{action:'end-turn',actorId:current(s)}).result.state,{action:'end-turn',actorId:'b'}).result.state;
const actor=(s,id)=>s.combatants.find(p=>p.id===id);
for(const moveId of ['blast-burn','frenzy-plant','giga-impact','hyper-beam','prismatic-laser','rock-wrecker']){
 const area=compiledAreaMoves[moveId];
 const rule=area??compiledDirectMoves[moveId];
 for(const [tier,level] of [1,5,10,17].entries()){
  const state=create({a:{level,moves:[{id:moveId,pp:3},'tackle','howl']},b:{maxHP:500}});
  const [count,sides]=rule.dice[tier].split('d').map(Number);
  const use={action:'attack',actorId:'a',targetId:area?'a':'b',moveId,...(area?.pointRange?{areaPoint:{x:5,y:0,elevation:0}}:{})};
  const faces=[area?1:19,...Array(count).fill(sides)];
  if(moveId==='blast-burn')faces.unshift(20);
  const first=command(state,use,{faces}).result.state;
  assert(actor(first,'b').currentHP<500,moveId);
  const recharge=advance(first);
  assert.equal(actor(recharge,'a').pokemon.learnedMoves[0].pp.remaining,2);
  assert.throws(()=>command(recharge,use),/Recharging prevents attacks/);
  const tackle={action:'attack',actorId:'a',targetId:'b',moveId:'tackle'};
  if(rule.recharge==='attacks')assert.throws(()=>command(recharge,tackle),/Recharging prevents attacks/);
  else assert(actor(command(recharge,tackle,{policy:'hit'}).result.state,'b').currentHP<actor(recharge,'b').currentHP);
  const howl={action:'attack',actorId:'a',targetId:'a',moveId:'howl'};
  const spent=command(recharge,howl).result.state;
  assert.equal(spent.turn.resources.actionAvailable,false);
  const recovered=advance(spent);
  assert.equal(actor(command(recovered,use,{faces}).result.state,'a').pokemon.learnedMoves[0].pp.remaining,1);
  if(!area){
   const miss=command(state,use,{faces:[1]}).result.state;
   assert.equal(actor(miss,'b').currentHP,500);
   assert.throws(()=>command(advance(miss),use),/Recharging prevents attacks/);
  }
 }
}
console.log('Recharge family: six moves at four tiers, full versus same-move restrictions, miss, PP, recovery and replay PASS');
