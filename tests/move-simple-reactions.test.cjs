const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const readyRoundTwo=state=>{while(state.turn.round<2){const id=state.initiative[state.turn.slotIndex].combatantIds[0];state=command(state,{action:'end-turn',actorId:id}).result.state;}return state;};

for(const [moveId,levels] of [['counter',[1,5,10,17]],['struggle-bug',[1,5,10,17]]]){
 for(const level of levels){
  let state=readyRoundTwo(create({rules:{rollMode:'manual'},initiative:[20,1],a:{moves:['tackle'],ac:5},b:{moves:[moveId],level,ac:5,scores:{str:30,dex:30}}}));
  const pending=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{policy:'hit'}).result.state;
  assert.equal(pending.pendingMoveReaction.offer.actorId,'b',moveId+' offered to hit defender at level '+level);
  assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,[moveId]);
  const result=command(pending,{action:'move-reaction',actorId:'b',moveId},{policy:'hit'}).result;
  assert.equal(actor(result.state,'b').pokemon.learnedMoves[0].pp.remaining,moveId==='counter'?4:2,moveId+' PP at level '+level);
  assert.equal(result.state.reactionAvailable.b,false,moveId+' reaction spent at level '+level);
  assert.ok(actor(result.state,'a').currentHP<actor(state,'a').currentHP,moveId+' retaliates at level '+level);
  assert.equal(result.state.pendingMoveReaction,undefined,moveId+' window resolves at level '+level);
 }
}

let state=readyRoundTwo(create({rules:{rollMode:'manual',activePokemonLimit:6,battlefield:'grid'},initiative:[20,1,2],a:{moves:['hypnosis'],level:17,scores:{wis:30}},b:{moves:['tackle'],position:{x:5,y:0,elevation:0}},extra:[{id:'c',side:1,spec:{moves:['crafty-shield'],position:{x:10,y:0,elevation:0}}}]}));
const pending=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'hypnosis'},{policy:'min'}).result.state;
assert.equal(pending.pendingMoveReaction.offer.actorId,'c','Crafty Shield offers to ally within 5 feet');
assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,['crafty-shield']);
const shielded=command(pending,{action:'move-reaction',actorId:'c',moveId:'crafty-shield'},{policy:'min'}).result.state;
assert.equal(actor(shielded,'b').volatile.some(x=>x.kind==='asleep'),false,'Crafty Shield cancels proposed status');
assert.equal(actor(shielded,'c').pokemon.learnedMoves[0].pp.remaining,2,'Crafty Shield spends PP');
assert.equal(shielded.reactionAvailable.c,false,'Crafty Shield spends reaction');
assert.equal(shielded.pendingMoveReaction,undefined,'Crafty Shield window resolves');
const declined=command(pending,{action:'move-reaction',actorId:'c'},{policy:'min'}).result.state;
assert.equal(actor(declined,'b').volatile.some(x=>x.kind==='asleep'),true,'declining Crafty Shield allows the status');
assert.equal(actor(declined,'c').pokemon.learnedMoves[0].pp.remaining,3,'declining Crafty Shield preserves PP');
assert.equal(declined.reactionAvailable.c,true,'declining Crafty Shield preserves reaction');

state=readyRoundTwo(create({rules:{rollMode:'manual',activePokemonLimit:6,battlefield:'grid'},initiative:[20,1,2],a:{moves:['spark'],level:17},b:{moves:['tackle'],position:{x:5,y:0,elevation:0}},extra:[{id:'c',side:1,spec:{moves:['crafty-shield'],position:{x:10,y:0,elevation:0}}}]}));
const directPending=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'spark'},{policy:'max'}).result.state;
assert.equal(directPending.pendingMoveReaction.offer.actorId,'c','Crafty Shield protects against direct move riders');
const directShielded=command(directPending,{action:'move-reaction',actorId:'c',moveId:'crafty-shield'},{policy:'min'}).result.state;
assert.equal(actor(directShielded,'b').nonvolatile?.kind,undefined,'Crafty Shield cancels direct move condition rider');

const blast=readyRoundTwo(create({
 rules:{rollMode:'manual',activePokemonLimit:6},
 a:{species:'machop',moves:['fire-blast'],scores:{str:30,dex:30}},
 b:{species:'machop',moves:['crafty-shield']},
 extra:[{id:'c',side:1,spec:{moves:['crafty-shield'],position:{x:10,y:0,elevation:0}}}],
 initiative:[20,15,1]
}));
const blastPending=command(blast,{action:'attack',actorId:'a',targetId:'b',moveId:'fire-blast'},{faces:[1,2,2,2]}).result.state;
assert.equal(blastPending.pendingMoveReaction.offer.actorId,'b');
const blastShielded=command(blastPending,{action:'move-reaction',actorId:'b',moveId:'crafty-shield'}).result.state;
assert.equal(blastShielded.pendingMoveReaction,undefined,'One Crafty Shield cancels the condition without offering redundant shields');
assert.equal(actor(blastShielded,'b').currentHP,184,'Protection leaves the direct save damage intact');
assert.equal(actor(blastShielded,'b').nonvolatile,undefined);
assert.equal(actor(blastShielded,'b').pokemon.learnedMoves[0].pp.remaining,2);
assert.equal(actor(blastShielded,'c').pokemon.learnedMoves[0].pp.remaining,3);

console.log('Counter, Struggle Bug and Crafty Shield reaction windows, scaled retaliation, costs, cancellation and replay PASS');
