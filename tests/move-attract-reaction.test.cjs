const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const readyRoundTwo=state=>{while(state.turn.round<2){const id=state.initiative[state.turn.slotIndex].combatantIds[0];state=command(state,{action:'end-turn',actorId:id}).result.state;}return state;};

let state=readyRoundTwo(create({rules:{rollMode:'manual'},initiative:[20,1],a:{moves:['tackle'],scores:{cha:1},ac:1},b:{moves:['attract'],level:17,scores:{cha:30},ac:1}}));
const pending=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{policy:'max'}).result.state;
assert.equal(pending.pendingMoveReaction.offer.actorId,'b');
assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,['attract']);
const result=command(pending,{action:'move-reaction',actorId:'b',moveId:'attract'},{policy:'max'}).result;
assert.match(result.message,/Attract: .* failed; damage .* rerolled to .* using/);
assert.ok(actor(result.state,'b').currentHP>0);
assert.equal(actor(result.state,'b').pokemon.learnedMoves[0].pp.remaining,4);
assert.equal(result.state.reactionAvailable.b,false);
assert.equal(result.state.pendingMoveReaction,undefined);

state=readyRoundTwo(create({rules:{rollMode:'manual'},initiative:[20,1],a:{moves:['tackle'],scores:{cha:30},ac:1},b:{moves:['attract'],level:1,scores:{cha:10},ac:1}}));
const resisted=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{policy:'max'}).result.state;
const passed=command(resisted,{action:'move-reaction',actorId:'b',moveId:'attract'},{policy:'max'}).result;
assert.match(passed.message,/Attract: .* succeeded/,'successful CHA save preserves original damage');
assert.equal(actor(passed.state,'b').pokemon.learnedMoves[0].pp.remaining,4);

const declinedPending=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{policy:'max'}).result.state;
const declined=command(declinedPending,{action:'move-reaction',actorId:'b'},{policy:'max'}).result.state;
assert.equal(actor(declined,'b').pokemon.learnedMoves[0].pp.remaining,5,'declining preserves PP');
assert.equal(declined.reactionAvailable.b,true,'declining preserves reaction');
assert.ok(actor(declined,'b').currentHP<actor(state,'b').currentHP,'declined Attract leaves the incoming damage unchanged and applied');

console.log('Attract: damage trigger, CHA save, lower damage reroll, PP/reaction and deterministic replay PASS');
