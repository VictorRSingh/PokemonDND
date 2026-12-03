const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {inferReaction}=require('../scripts/infer-handbook-reaction.cjs');
const {battleView}=require('../src/engine/core/v2/turns.ts');
const {prototypeAction}=require('../src/engine/core/prototype.ts');
const {withDice}=require('../src/engine/core/random.ts');

const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const end=actorId=>({action:'end-turn',actorId});
const attack=(moveId='tackle',targetId='b')=>({action:'attack',actorId:'a',targetId,moveId});
const answer=moveId=>({action:'move-reaction',actorId:'b',moveId});
const ready=(b,moveId='tackle')=>command(create({a:{moves:[moveId]},b,initiative:[1,20]}),end('b')).result.state;

const source=require('../public/data/move_list.json').find(move=>move.name==='Endure');
assert(inferReaction(source));
assert.equal(inferReaction({...source,description:source.description+' The user becomes immune to damage.'}),undefined);
const state=ready({hp:4,tempHP:2,moves:['endure','reflect']});
const pending=command(state,attack(),{faces:[19,6]}).result.state;
assert.deepEqual(pending.pendingMoveReaction.faces,[19,6]);
assert.deepEqual(pending.pendingMoveReaction.offer.moveIds.slice().sort(),['endure','reflect']);
assert.equal(pending.pendingMoveReaction.offer.incomingDamage,6);
assert.deepEqual(pending.combatants,state.combatants);
const first=command(pending,answer('endure')).result;
assert.equal(first.state.status,'active');
assert.equal(actor(first.state,'b').currentHP,1);
assert.equal(actor(first.state,'b').temporaryHP,0);
assert.equal(first.state.reactionAvailable.b,false);
assert.equal(actor(first.state,'b').pokemon.learnedMoves[0].pp.remaining,2);
assert.equal(first.events.attackBreakdown.damage.final,5);
assert.equal(command(pending,answer()).result.state.status,'completed');

const next=command(command(first.state,end('a')).result.state,end('b')).result.state;
const repeat=command(next,attack(),{faces:[19,6]}).result.state;
const success=command(repeat,answer('endure'),{faces:[16]}).result.state;
assert.equal(actor(success,'b').currentHP,1);
assert.deepEqual(actor(success,'b').attemptedDefensiveReactions,['endure']);
const failure=command(repeat,answer('endure'),{faces:[15]}).result.state;
assert.equal(failure.status,'completed');
assert.equal(actor(failure,'b').currentHP,0);
assert.equal(actor(failure,'b').pokemon.learnedMoves[0].pp.remaining,1);

const local=battleView({...state,rules:{...state.rules,rollMode:'digital'}});
const locallyResolved=withDice([19,6],true,()=>prototypeAction(local,registry,'tackle','a','b',true,undefined,undefined,()=> 'endure')).result;
assert.equal(actor(locallyResolved.state,'b').currentHP,1);

for(const b of [{hp:1,tempHP:6},{hp:7},{hp:1,species:'gastly'},{hp:1,moves:[{id:'endure',pp:0}]}]){
 const result=command(ready({moves:['endure'],...b}),attack(),{faces:[19,6]}).result.state;
 assert.equal(result.pendingMoveReaction,undefined);
}
assert.equal(command(state,attack(),{faces:[1]}).result.state.pendingMoveReaction,undefined);

const nonlethal=command(ready({hp:1,moves:['endure']},'false-swipe'),attack('false-swipe'),{faces:[19,6]}).result.state;
assert.equal(nonlethal.pendingMoveReaction,undefined);
assert.equal(actor(nonlethal,'b').currentHP,1);
const area=command(ready({hp:1,moves:['endure']},'flamethrower'),{
 ...attack('flamethrower','a'),areaPoint:{x:5,y:0,elevation:0}
},{policy:'max'}).result.state;
assert.equal(area.pendingMoveReaction,undefined);
assert.equal(actor(area,'b').currentHP,0);

const combo=ready({hp:1,moves:['endure']},'double-kick');
const hit=command(combo,attack('double-kick'),{faces:[19,6]}).result.state;
const two=command(hit,answer('endure'),{faces:[19,6]}).result;
assert.deepEqual(two.events.attackBreakdown.multiHit.strikes.map(s=>s.damage.final),[0,6]);
assert.equal(actor(two.state,'b').currentHP,0);
console.log('Endure: pre-faint choice, temporary HP, alternatives, multi-hit, PP, repeat threshold and replay PASS');
