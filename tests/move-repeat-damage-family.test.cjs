const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

const position=(x,y)=>({x,y,elevation:0});
const active=s=>s.initiative[s.turn.slotIndex].combatantIds[0];
const actor=(s,id)=>s.combatants.find(p=>p.id===id);
function advanceTo(state,id){
 for(let i=0;i<=state.combatants.length;i++){
  if(active(state)===id&&state.turn.resources.actionAvailable)return state;
  state=command(state,{action:'end-turn',actorId:active(state)}).result.state;
 }
 throw Error('Combatant turn unavailable: '+id);
}
function use(state,actorId,targetId,moveId,faces){
 return command(state,{action:'attack',actorId,targetId,moveId},{faces}).result;
}
function damageDice(result){
 return result.events.attackBreakdown.damage.rolls[0].faces.length;
}

const echo='echoed-voice';
for(const [level,base,sides] of [[1,1,6],[5,1,12],[10,2,8],[17,4,6]]){
 const initial=create({
  a:{level,moves:[echo]},
  b:{position:position(5,0),maxHP:1000},
  extra:['c','d','e','f'].map((id,index)=>({id,side:0,spec:{level,moves:[echo],position:position(0,5*(index+1))}})),
  initiative:[20,1,18,16,14,12]
 });
 let state=initial;
 const turnOrder=state.initiative.flatMap(slot=>slot.combatantIds).filter(id=>id!=='b');
 for(const [index,id] of turnOrder.entries()){
  state=advanceTo(state,id);
  const count=base*Math.min(8,2**index);
  const natural=index===4?20:19;
  const outcome=use(state,id,'b',echo,[natural,...Array(count*(natural===20?2:1)).fill(2)]);
  assert.equal(damageDice(outcome),count*(natural===20?2:1));
  assert.equal(outcome.events.attackBreakdown.damage.rolls[0].sides,sides);
  state=outcome.state;
 }
 state=advanceTo(state,'a');
 assert(!actor(state,'a').modifiers.some(m=>m.kind===echo));

 const a=use(initial,'a','b',echo,[19,...Array(base).fill(2)]).state;
 const second=turnOrder[1],third=turnOrder[2];
 const miss=use(advanceTo(a,second),second,'b',echo,[1]);
 assert(!actor(miss.state,'a').modifiers.some(m=>m.kind===echo));
 assert.equal(damageDice(use(advanceTo(miss.state,third),third,'b',echo,[19,...Array(base).fill(2)])),base);
}

const outOfRange=create({
 a:{position:position(-25,0),moves:[echo]},
 b:{position:position(0,0)},
 extra:[{id:'c',side:0,spec:{position:position(25,0),moves:[echo]}}],
 initiative:[20,1,10]
});
const firstEcho=use(outOfRange,'a','b',echo,[19,2]).state;
assert.equal(damageDice(use(advanceTo(firstEcho,'c'),'c','b',echo,[19,2])),1);

const punch='power-up-punch';
for(const [level,base] of [[1,1],[5,2],[10,3],[17,4]]){
 let state=create({
  a:{level,moves:[{id:punch,pp:12}]},
  b:{maxHP:1000},
  extra:[{id:'c',side:1,spec:{position:position(0,5),maxHP:1000}}],
  initiative:[20,1,2]
 });
 const hit=(target,count)=>use(advanceTo(state,'a'),'a',target,punch,[19,...Array(count).fill(2)]);
 for(let prior=0;prior<=base+1;prior++){
  const count=base+Math.min(base,prior);
  const outcome=hit('b',count);
  assert.equal(damageDice(outcome),count);
  state=outcome.state;
 }
 state=hit('c',base).state;
 state=hit('b',base).state;
 state=use(advanceTo(state,'a'),'a','b',punch,[1]).state;
 assert(!actor(state,'a').modifiers.some(m=>m.kind===punch));
 assert.equal(damageDice(hit('b',base)),base);
}
console.log('Echoed Voice and Power-Up Punch: four tiers, caps, miss and target resets, expiry and replay PASS');
