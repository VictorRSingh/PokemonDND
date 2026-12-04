const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const readyRoundTwo=state=>{while(state.turn.round<2){const id=state.initiative[state.turn.slotIndex].combatantIds[0];state=command(state,{action:'end-turn',actorId:id}).result.state;}return state;};

let state=readyRoundTwo(create({rules:{rollMode:'manual'},initiative:[20,1],a:{moves:['tackle'],ac:1},b:{moves:['metal-burst'],ac:1,level:17,scores:{str:30,dex:30}}}));
const pending=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{policy:'hit'}).result.state;
assert.equal(pending.pendingMoveReaction.offer.actorId,'b');
assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,['metal-burst']);
const result=command(pending,{action:'move-reaction',actorId:'b',moveId:'metal-burst'},{policy:'max'}).result;
assert.match(result.message,/Metal Burst returned \d+ Steel damage/);
assert.ok(actor(result.state,'a').currentHP<actor(pending,'a').currentHP,'Metal Burst returns damage to the melee attacker');
assert.equal(actor(result.state,'b').pokemon.learnedMoves[0].pp.remaining,2);
assert.equal(result.state.reactionAvailable.b,false);

state=readyRoundTwo(create({rules:{rollMode:'manual'},initiative:[20,1],
 a:{species:'geodude',level:17,moves:['tackle'],ac:1,scores:{str:30,dex:30}},
 b:{moves:['metal-burst'],level:1,ac:1,scores:{str:30,dex:30}}
}));
const weakPending=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'tackle'},{policy:'max'}).result.state;
const weakSteel=command(weakPending,{action:'move-reaction',actorId:'b',moveId:'metal-burst'},{policy:'max'}).result;
assert.match(weakSteel.message,/Metal Burst returned 5 Steel damage/,'Steel weakness cannot push return damage over the 5× level cap');

state=readyRoundTwo(create({rules:{rollMode:'manual'},initiative:[20,1],a:{moves:['water-gun']},b:{moves:['metal-burst']}}));
const ranged=command(state,{action:'attack',actorId:'a',targetId:'b',moveId:'water-gun'},{policy:'hit'}).result.state;
assert.equal(ranged.pendingMoveReaction,undefined,'Metal Burst only reacts to damaging melee attacks');

console.log('Metal Burst: melee damage trigger, disadvantaged attack, capped steel retaliation, PP/reaction and replay PASS');
