const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {inferReaction}=require('../scripts/infer-handbook-reaction.cjs');

const bunker='baneful-bunker',spiky='spiky-shield';
const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const attack=(moveId='tackle')=>({action:'attack',actorId:'a',targetId:'b',moveId});
const end=actorId=>({action:'end-turn',actorId});
const choose=moveId=>({action:'move-reaction',actorId:'b',moveId});
function ready(id,moveId='tackle',a={},b={}){
 return command(create({a:{...a,moves:[moveId]},b:{...b,moves:[id]},initiative:[1,20]}),end('b')).result.state;
}

for(const [id,name,prefix,faces] of [
 [bunker,'Baneful Bunker',[],[19,6]],
 [spiky,'Spiky Shield',[19],[6]]
]){
 const source=require('../public/data/move_list.json').find(move=>move.name===name);
 assert(inferReaction(source));
 assert.equal(inferReaction({...source,description:source.description+' The shield lasts another round.'}),undefined);
 const initial=ready(id,'tackle',{species:'squirtle'},{tempHP:2});
 const pending=command(initial,attack(),{faces:prefix}).result.state;
 assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,[id]);
 assert.deepEqual(pending.pendingMoveReaction.faces,prefix);
 assert.deepEqual(pending.combatants,initial.combatants);
 const first=command(pending,choose(id),{faces}).result;
 assert.equal(first.events.attackBreakdown.accuracy.hit,true);
 assert.equal(first.events.attackBreakdown.damage.final,0);
 assert.equal(actor(first.state,'b').currentHP,200);
 assert.equal(actor(first.state,'b').temporaryHP,2);
 assert.equal(actor(first.state,'b').pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(first.state.reactionAvailable.b,false);
 assert.deepEqual(actor(first.state,'b').attemptedDefensiveReactions,[id]);
 assert.equal(actor(first.state,'a').currentHP,id===spiky?196:200);
 assert.equal(actor(first.state,'a').nonvolatile?.kind,id===bunker?'poisoned':undefined);

 const afterAttacker=command(first.state,end('a')).result.state;
 const refreshed=command(afterAttacker,end('b')).result.state;
 const repeat=command(refreshed,attack(),{faces:prefix}).result.state;
 const repeatedFaces=id===bunker?[19,19,6]:faces;
 const success=command(repeat,choose(id),{faces:[16,...repeatedFaces]}).result;
 assert.equal(success.events.attackBreakdown.damage.final,0);
 const failure=command(repeat,choose(id),{faces:[15,...repeatedFaces]}).result;
 assert.equal(failure.events.attackBreakdown.damage.final,6);
 assert.equal(actor(failure.state,'b').pokemon.learnedMoves[0].pp.remaining,1);
}

const miss=command(ready(bunker),attack()).result.state;
assert.equal(actor(command(miss,choose(bunker),{faces:[1]}).result.state,'a').nonvolatile,undefined);
assert.equal(command(ready(spiky),attack(),{faces:[1]}).result.state.pendingMoveReaction,undefined);

const ranged=command(ready(bunker,'ember'),attack('ember')).result.state;
const blocked=command(ranged,choose(bunker),{faces:[19,6]}).result.state;
assert.equal(actor(blocked,'a').nonvolatile,undefined);
assert.equal(actor(blocked,'b').nonvolatile?.kind,'burned');
assert.equal(actor(blocked,'b').currentHP,200);
assert.equal(command(ready(spiky,'ember'),attack('ember'),{faces:[19,6]}).result.state.pendingMoveReaction,undefined);

const immune=command(ready(bunker,'tackle',{species:'bulbasaur'}),attack()).result.state;
assert.equal(actor(command(immune,choose(bunker),{faces:[19,6]}).result.state,'a').nonvolatile,undefined);
const guaranteed=command(ready(spiky,'aerial-ace'),attack('aerial-ace')).result.state;
assert.deepEqual(guaranteed.pendingMoveReaction.offer.moveIds,[spiky]);
const faint=command(ready(spiky,'tackle',{species:'squirtle',hp:4}),attack(),{faces:[19]}).result.state;
assert.equal(command(faint,choose(spiky),{faces:[6]}).result.state.status,'completed');
console.log('Baneful Bunker and Spiky Shield: targeting and hit windows, damage and riders, typed retaliation, repeat threshold, PP and replay PASS');
