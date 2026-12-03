const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {inferReaction}=require('../scripts/infer-handbook-reaction.cjs');
const {battleView}=require('../src/engine/core/v2/turns.ts');
const {prototypeAction}=require('../src/engine/core/prototype.ts');
const {withDice}=require('../src/engine/core/random.ts');

const run={action:'attack',actorId:'a',targetId:'b',moveId:'tackle'};
const answer=moveId=>({action:'move-reaction',actorId:'b',moveId});
const target=s=>s.combatants.find(p=>p.id==='b');
function ready(moves,level=1,move='tackle'){
 const state=create({a:{moves:[move]},b:{moves,level,ac:12},initiative:[1,20]});
 return command(state,{action:'end-turn',actorId:'b'}).result.state;
}

const state=ready(['lucky-chant','withdraw']);
const critical=command(state,run,{faces:[20]}).result.state;
assert.deepEqual(critical.pendingMoveReaction.offer.moveIds,['lucky-chant']);
assert.deepEqual(critical.pendingMoveReaction.faces,[20]);
assert.deepEqual(critical.combatants,state.combatants);
const normal=command(critical,answer('lucky-chant'),{faces:[6]}).result;
assert.equal(normal.events.attackBreakdown.accuracy.hit,true);
assert.equal(normal.events.attackBreakdown.accuracy.critical,false);
assert.deepEqual(normal.events.attackBreakdown.damage.rolls[0].faces,[6]);
assert.equal(target(normal.state).currentHP,194);
assert.equal(normal.state.reactionAvailable.b,false);
assert.equal(target(normal.state).pokemon.learnedMoves[0].pp.remaining,2);
assert.equal(command(critical,answer(),{faces:[6,6]}).result.events.attackBreakdown.accuracy.critical,true);

for(const [level,face,raisedAC] of [[1,11,14],[9,11,14],[10,12,15],[17,12,15]]){
 const readyState=ready(['withdraw'],level);
 const pending=command(readyState,run,{faces:[face]}).result.state;
 assert.deepEqual(pending.pendingMoveReaction.faces,[face]);
 assert.deepEqual(pending.pendingMoveReaction.offer.moveIds,['withdraw']);
 const avoided=command(pending,answer('withdraw')).result;
 assert.equal(avoided.events.attackBreakdown.accuracy.ac,raisedAC);
 assert.equal(avoided.events.attackBreakdown.accuracy.hit,false);
 assert.equal(target(avoided.state).armorClass,12);
 assert.equal(target(avoided.state).currentHP,200);
 assert.equal(target(avoided.state).pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(avoided.state.reactionAvailable.b,false);
 assert.equal(command(readyState,run,{faces:[face+1,6]}).result.state.pendingMoveReaction,undefined);
 assert.equal(command(readyState,run,{faces:[1]}).result.state.pendingMoveReaction,undefined);
}
const local=battleView({...state,rules:{...state.rules,rollMode:'digital'}});
const localResult=withDice([11],true,()=>prototypeAction(local,registry,'tackle','a','b',true,undefined,undefined,()=> 'withdraw')).result;
assert.equal(localResult.attackBreakdown.accuracy.hit,false);
const guaranteed=ready(['withdraw','lucky-chant'],1,'aerial-ace');
assert.equal(command(guaranteed,{...run,moveId:'aerial-ace'},{faces:[6]}).result.state.pendingMoveReaction,undefined);
for(const name of ['Lucky Chant','Withdraw']){
 const source=require('../public/data/move_list.json').find(move=>move.name===name);
 assert(inferReaction(source));
 assert.equal(inferReaction({...source,description:source.description+' This also heals you.'}),undefined);
}
console.log('Lucky Chant and Withdraw: critical downgrade, AC tiers, automatic attacks, PP, local sandbox and replay PASS');
