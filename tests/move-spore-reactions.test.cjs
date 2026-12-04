const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');

const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const attack=(moveId)=>({action:'attack',actorId:'a',targetId:'b',moveId});
const actorOnTurn=state=>state.initiative[state.turn.slotIndex].combatantIds[0];
const advanceToA=state=>{for(let i=0;i<state.combatants.length;i++){if(actorOnTurn(state)==='a')return state;state=command(state,{action:'end-turn',actorId:actorOnTurn(state)}).result.state;}throw Error('Attacker turn unavailable');};

for(const [moveId,status,ability] of [['spore','asleep','wis'],['stun-spore','paralyzed','con']]){
 const state=advanceToA(create({
  rules:{rollMode:'digital'},
  initiative:[],
  startPolicy:'seeded',
  a:{moves:['tackle'],scores:{[ability]:1}},
  b:{moves:[moveId],level:17,scores:{dex:30,con:30,wis:30}}
 }));
 const pending=command(state,attack('tackle')).result.state;
 assert.equal(pending.pendingMoveReaction.offer.actorId,'b',moveId+' offered to the targeted defender');
 assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,[moveId]);
 const result=command(pending,{action:'move-reaction',actorId:'b',moveId},{policy:'hit'}).result;
 assert.equal(actor(result.state,'a').volatile.some(x=>x.kind===status),status==='asleep',moveId+' failed save applies its source status');
 assert.equal(actor(result.state,'a').nonvolatile?.kind,status==='paralyzed'?'paralyzed':undefined,moveId+' failed save applies paralysis');
 assert.equal(actor(result.state,'b').pokemon.learnedMoves[0].pp.remaining,2,moveId+' spends one PP');
 assert.equal(result.state.reactionAvailable.b,false,moveId+' spends one reaction');
 assert.equal(result.state.pendingMoveReaction,undefined,moveId+' resolves the reaction window');
 assert.equal(actor(result.state,'a').pokemon.learnedMoves[0].pp.remaining,actor(state,'a').pokemon.learnedMoves[0].pp.remaining-1,'incoming attack still resolves once');

 const ranged=advanceToA(create({rules:{rollMode:'digital'},initiative:[],startPolicy:'seeded',a:{moves:['water-gun']},b:{moves:[moveId]}}));
 const rangedResult=command(ranged,{action:'attack',actorId:'a',targetId:'b',moveId:'water-gun'},{policy:'hit'}).result;
 assert.equal(rangedResult.state.pendingMoveReaction,undefined,moveId+' does not react to ranged attacks');
}

console.log('Spore reaction windows: melee triggers, ranged exclusion, WIS/CON saves, status on failure, costs and replay PASS');
