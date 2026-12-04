const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const readyRoundTwo=state=>{while(state.turn.round<2){const id=state.initiative[state.turn.slotIndex].combatantIds[0];state=command(state,{action:'end-turn',actorId:id}).result.state;}return state;};

for(const moveId of ['tackle','boomburst','rock-slide']){
 let state=readyRoundTwo(create({rules:{rollMode:'manual'},initiative:[20,1],a:{moves:[moveId],scores:{wis:1},position:{x:0,y:0,elevation:0}},b:{moves:['grudge'],level:17,hp:1,maxHP:200,scores:{wis:30,cha:30},position:{x:5,y:0,elevation:0}}}));
 const pending=command(state,{action:'attack',actorId:'a',targetId:moveId==='boomburst'?'a':'b',moveId},{policy:'max'}).result.state;
 assert.equal(pending.pendingMoveReaction.offer.actorId,'b',moveId+' opens lethal damage reaction');
 assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,['grudge']);
 const result=command(pending,{action:'move-reaction',actorId:'b',moveId:'grudge'},{policy:'max'}).result.state;
 assert.equal(actor(result,'b').currentHP,0,moveId+' still faints after Grudge');
 assert.equal(actor(result,'a').pokemon.learnedMoves.find(x=>x.moveId===moveId).pp.remaining,0,moveId+' PP is depleted after failed WIS save');
 assert.equal(actor(result,'b').pokemon.learnedMoves[0].pp.remaining,2,moveId+' spends Grudge PP');
 assert.notEqual(result.reactionAvailable.b,true,moveId+' spends reaction before faint cleanup');
}

let state=readyRoundTwo(create({rules:{rollMode:'manual'},initiative:[20,1],a:{moves:['tackle'],scores:{wis:30},position:{x:0,y:0,elevation:0}},b:{moves:['grudge'],level:1,hp:1,maxHP:200,scores:{wis:10,cha:10},position:{x:5,y:0,elevation:0}}}));
const pending=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{policy:'max'}).result.state;
const passed=command(pending,{action:'move-reaction',actorId:'b',moveId:'grudge'},{policy:'max'}).result;
assert.match(passed.message,/Grudge: .* succeeded/);
assert.equal(actor(passed.state,'a').pokemon.learnedMoves.find(x=>x.moveId==='tackle').pp.remaining,19,'successful WIS save preserves the attacking move PP apart from its normal cost');

let duplicate=create({rules:{rollMode:'manual'},initiative:[20,1],a:{moves:['tackle']},b:{moves:['grudge','substitute'],hp:11}});
duplicate=command(duplicate,{action:'end-turn',actorId:'a'}).result.state;
duplicate=command(duplicate,{action:'attack',actorId:'b',targetId:'b',moveId:'substitute'},{policy:'seeded'}).result.state;
duplicate=command(duplicate,{action:'end-turn',actorId:'b'}).result.state;
const absorbed=command(duplicate,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{faces:[18,6]}).result.state;
assert.equal(absorbed.pendingMoveReaction,undefined,'damage absorbed by Substitute cannot trigger Grudge');
assert.ok(actor(absorbed,'b').currentHP>0,'the remaining damage only reaches the Pokémon after Substitute absorbs part');

console.log('Grudge: lethal direct/area damage trigger, WIS save, PP depletion, reaction costs and deterministic replay PASS');
