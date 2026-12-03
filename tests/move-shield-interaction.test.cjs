const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const actor=(s,id)=>s.combatants.find(p=>p.id===id);
const end=actorId=>({action:'end-turn',actorId});
const attack=moveId=>({action:'attack',actorId:'a',targetId:'b',moveId});
const choose=moveId=>({action:'move-reaction',actorId:'b',moveId});
const ready=(move,b={})=>command(create({a:{species:'rattata',moves:[move]},b:{species:'rattata',...b},initiative:[1,20]}),end('b')).result.state;
const raw=command(ready('brick-break'),attack('brick-break'),{faces:[19,12]}).result.events.attackBreakdown.damage.final;
assert(raw>0);
const harden=ready('brick-break',{modifiers:[{kind:'harden',amount:5,expiresRound:10,expiresOnTurn:true}]});
assert.equal(command(harden,attack('brick-break'),{faces:[19,12]}).result.events.attackBreakdown.damage.final,raw);
for(const [id,prefix,remaining] of [
 ['reflect',[19,12],[]],['baneful-bunker',[],[19,12]],['spiky-shield',[19],[12]]
]){
 const state=ready('brick-break',{moves:[id],tempHP:2});
 const pending=command(state,attack('brick-break'),{faces:prefix}).result.state;
 assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,[id]);
 const resolved=command(pending,choose(id),{faces:remaining}).result;
 assert.equal(resolved.events.attackBreakdown.damage.final,raw);
 assert.equal(actor(resolved.state,'b').currentHP,200-(raw-2));
 assert.equal(actor(resolved.state,'b').temporaryHP,0);
 assert.equal(actor(resolved.state,'b').pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(resolved.state.reactionAvailable.b,false);
 assert.equal(actor(resolved.state,'a').currentHP,200);
 assert.equal(actor(resolved.state,'a').nonvolatile,undefined);
}
const protect=command(ready('brick-break',{moves:['protect']}),attack('brick-break')).result.state;
assert.equal(actor(command(protect,choose('protect')).result.state,'b').currentHP,200);
const endure=command(ready('brick-break',{moves:['endure'],hp:1}),attack('brick-break'),{faces:[19,12]}).result.state;
assert.deepEqual(endure.pendingMoveReaction.offer.moveIds,['endure']);
assert.equal(actor(command(endure,choose('endure')).result.state,'b').currentHP,1);
const immune=command(ready('brick-break',{species:'gastly'}),attack('brick-break'),{faces:[19,12]}).result;
assert.equal(immune.events.attackBreakdown.damage.final,0);
for(const id of ['protect','detect']){
 const initial=ready('feint',{moves:[id]});
 const pending=command(initial,attack('feint')).result.state;
 assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,[id]);
 const declined=command(pending,choose(),{faces:[19,6]}).result;
 const first=command(pending,choose(id),{faces:[19,6]});
 assert.equal(first.result.events.attackBreakdown.damage.final,declined.events.attackBreakdown.damage.final);
 assert.deepEqual(first.rolls.map(r=>r.value),[19,6]);
 assert.equal(actor(first.result.state,'b').pokemon.learnedMoves[0].pp.remaining,2);
 assert.deepEqual(actor(first.result.state,'b').attemptedDefensiveReactions,[id]);
 assert.equal(first.result.state.reactionAvailable.b,false);
 const next=command(command(first.result.state,end('a')).result.state,end('b')).result.state;
 const again=command(next,attack('feint')).result.state;
 const repeated=command(again,choose(id),{faces:[19,6]});
 assert.equal(repeated.result.events.attackBreakdown.damage.final,declined.events.attackBreakdown.damage.final);
 assert.deepEqual(repeated.rolls.map(r=>r.value),[19,6]);
 assert.equal(actor(repeated.result.state,'b').pokemon.learnedMoves[0].pp.remaining,1);
 const miss=command(pending,choose(id),{faces:[1]}).result;
 assert.equal(miss.events.attackBreakdown.accuracy.hit,false);
 assert.equal(actor(miss.state,'b').currentHP,200);
 assert.equal(miss.state.reactionAvailable.b,false);
 const other=command(ready('feint-attack',{moves:[id]}),attack('feint-attack')).result.state;
 assert.equal(actor(command(other,choose(id)).result.state,'b').currentHP,200);
}
console.log('Brick Break and Feint: passive and reaction reductions, immunity, avoidance and survival distinction, PP, repeat attempts and dice replay PASS');
