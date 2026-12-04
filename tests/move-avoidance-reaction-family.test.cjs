const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {inferReaction}=require('../scripts/infer-handbook-reaction.cjs');
const {battleView}=require('../src/engine/core/v2/turns.ts');
const {prototypeAction}=require('../src/engine/core/prototype.ts');
const {PendingMoveReaction}=require('../src/engine/core/move-reactions.ts');
const {withDice}=require('../src/engine/core/random.ts');

const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const attack=(moveId,targetId='b')=>({action:'attack',actorId:'a',targetId,moveId});
const end=actorId=>({action:'end-turn',actorId});
const respond=(actorId,moveId)=>({action:'move-reaction',actorId,moveId});
const ready=spec=>command(create({...spec,initiative:spec.initiative??[1,20]}),end('b')).result.state;

for(const [id,name] of [['protect','Protect'],['detect','Detect']]){
 const source=require('../public/data/move_list.json').find(move=>move.name===name);
 assert(inferReaction(source));
 assert.equal(inferReaction({...source,description:source.description+' This lasts one round.'}),undefined);
 const state=ready({a:{moves:['hypnosis']},b:{moves:[id]}});
 const pending=command(state,attack('hypnosis')).result.state;
 assert.equal(pending.pendingMoveReaction.offer.incomingMove,'Hypnosis');
 assert.deepEqual(pending.pendingMoveReaction.faces,[]);
 assert.deepEqual(pending.combatants,state.combatants);
 const declined=command(pending,respond('b'),{faces:[1]}).result.state;
 assert(actor(declined,'b').volatile.some(effect=>effect.kind==='asleep'));
 assert.equal(actor(declined,'b').attemptedDefensiveReactions,undefined);
 const first=command(pending,respond('b',id));
 assert.deepEqual(first.rolls,[]);
 assert.deepEqual(actor(first.result.state,'b').attemptedDefensiveReactions,[id]);
 assert.equal(actor(first.result.state,'b').pokemon.learnedMoves[0].pp.remaining,2);
 assert.equal(actor(first.result.state,'b').volatile.length,0);
 assert.equal(first.result.state.reactionAvailable.b,false);
 assert.equal(first.result.state.turn.resources.actionAvailable,false);
 assert.equal(actor(first.result.state,'a').pokemon.learnedMoves[0].pp.remaining,actor(state,'a').pokemon.learnedMoves[0].pp.remaining-1);
 const foeTurn=command(first.result.state,end('a')).result.state;
 const refreshed=command(foeTurn,end('b')).result.state;
 const second=command(refreshed,attack('hypnosis')).result.state;
 const failed=command(second,respond('b',id),{faces:[15,1]}).result.state;
 assert(actor(failed,'b').volatile.some(effect=>effect.kind==='asleep'));
 assert.equal(actor(failed,'b').pokemon.learnedMoves[0].pp.remaining,1);
 assert.equal(failed.reactionAvailable.b,false);
 const succeeded=command(second,respond('b',id),{faces:[16]}).result.state;
 assert.equal(actor(succeeded,'b').volatile.length,0);
 assert.deepEqual(actor(succeeded,'b').attemptedDefensiveReactions,[id]);
 const local=battleView({...state,rules:{...state.rules,rollMode:'digital'}});
 const use=select=>prototypeAction(local,registry,'hypnosis','a','b',true,undefined,undefined,select);
 assert.throws(()=>withDice([],true,()=>use(offer=>{throw new PendingMoveReaction(offer);})),PendingMoveReaction);
 assert.equal(actor(withDice([],true,()=>use(()=>id)).result.state,'b').volatile.length,0);
}

const guaranteed=ready({a:{moves:['aerial-ace']},b:{moves:['protect'],hp:1}});
const guaranteedPending=command(guaranteed,attack('aerial-ace')).result.state;
assert.equal(actor(command(guaranteedPending,respond('b','protect')).result.state,'b').currentHP,1);

const area=ready({a:{moves:['flamethrower']},b:{moves:['protect']},extra:[
 {id:'c',side:1,spec:{moves:['detect'],position:{x:10,y:0,elevation:0}}}
],initiative:[1,20,10]});
const areaReady=command(area,end('c')).result.state;
const aoe={...attack('flamethrower','a'),areaPoint:{x:5,y:0,elevation:0}};
const firstArea=command(areaReady,aoe).result.state;
assert.equal(firstArea.pendingMoveReaction.offer.actorId,'b');
const secondArea=command(firstArea,respond('b','protect')).result.state;
assert.equal(secondArea.pendingMoveReaction.offer.actorId,'c');
const resolved=command(secondArea,respond('c'),{policy:'min'}).result.state;
assert.equal(actor(resolved,'b').currentHP,200);
assert.equal(actor(resolved,'b').nonvolatile,undefined);
assert(actor(resolved,'c').currentHP<200);

const cloud=ready({a:{moves:['smog']},b:{moves:['detect']}});
const placed=command(cloud,{...attack('smog','a'),areaPoint:{x:5,y:0,elevation:0}}).result.state;
const cloudPending=command({...placed,reactionAvailable:{...placed.reactionAvailable,b:false}},end('a')).result.state;
assert.equal(cloudPending.pendingMoveReaction.offer.incomingMove,'Smog');
assert.equal(cloudPending.pendingMoveReaction.offer.actorId,'b');
const cloudResolved=command(cloudPending,respond('b','detect')).result.state;
assert.equal(actor(cloudResolved,'b').currentHP,200);
assert.equal(actor(cloudResolved,'b').nonvolatile,undefined);
assert.equal(cloudResolved.reactionAvailable.b,false);
assert.equal(cloudResolved.poisonClouds.length,1);

const armor=ready({a:{moves:['tackle','protect']},b:{moves:['acid-armor'],modifiers:[
 {kind:'acid-armor',dc:12,expiresRound:10,expiresOnTurn:true}
]}});
const retaliation=command(armor,attack('tackle'),{faces:[19,6,19]}).result.state;
assert.equal(retaliation.pendingMoveReaction.offer.incomingMove,'Acid Armor');
assert.equal(retaliation.pendingMoveReaction.offer.actorId,'a');
assert.deepEqual(retaliation.pendingMoveReaction.faces,[19,6,19]);
const avoidedRetaliation=command(retaliation,respond('a','protect')).result.state;
assert.equal(actor(avoidedRetaliation,'a').currentHP,200);
assert(actor(avoidedRetaliation,'b').currentHP<200);
console.log('Protect and Detect: targeted moves, area saves and riders, turn-start saves, PP, repeat threshold and replay PASS');
