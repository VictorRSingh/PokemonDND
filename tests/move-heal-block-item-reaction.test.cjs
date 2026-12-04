'use strict';
const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {applyV2Combat}=require('../src/engine/core/v2/combat.ts');
const {readV2Snapshot}=require('../src/engine/core/v2/snapshot.ts');
const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const readyRoundTwo=state=>{
 while(state.turn.round<2){
  const id=state.initiative[state.turn.slotIndex].combatantIds[0];
  state=command(state,{action:'end-turn',actorId:id}).result.state;
 }
 return state;
};
const potionContext={registry,potion:{trainerId:'lab-team'}};
const attempt=state=>applyV2Combat(state,state.version,{action:'use-potion',actorId:'a',targetId:'a'},potionContext,[4,4]);
const setup=()=>readyRoundTwo(create({rules:{rollMode:'manual'},initiative:[20,1],a:{moves:['tackle'],hp:10},b:{moves:['heal-block']}}));

const blockedStart=setup(),blockedPending=attempt(blockedStart).result.state;
assert.equal(blockedPending.pendingMoveReaction.command.action,'use-potion');
assert.equal(blockedPending.pendingMoveReaction.offer.actorId,'b');
assert.deepEqual(blockedPending.pendingMoveReaction.offer.moveIds,['heal-block']);
const blocked=applyV2Combat(blockedPending,blockedPending.version,{action:'move-reaction',actorId:'b',moveId:'heal-block'},potionContext).result;
assert.equal(actor(blocked.state,'a').currentHP,10);
assert.equal(blocked.events.item.healed,0);
assert.equal(actor(blocked.state,'b').pokemon.learnedMoves[0].pp.remaining,2);
assert.equal(blocked.state.reactionAvailable.b,false);
assert.equal(blocked.state.pendingMoveReaction,undefined);
assert.match(blocked.message,/Heal Block prevented/);
const blockedReplay=applyV2Combat(blockedPending,blockedPending.version,{action:'move-reaction',actorId:'b',moveId:'heal-block'},potionContext).result;
assert.deepEqual(blockedReplay,blocked,'stored potion dice and reaction choice replay deterministically');

const declinedStart=setup(),declinedPending=attempt(declinedStart).result.state;
const declined=applyV2Combat(declinedPending,declinedPending.version,{action:'move-reaction',actorId:'b'},potionContext).result;
assert.ok(actor(declined.state,'a').currentHP>10);
assert.ok(declined.events.item.healed>0);
assert.equal(actor(declined.state,'b').pokemon.learnedMoves[0].pp.remaining,3);
assert.equal(declined.state.reactionAvailable.b,true);
const turnStart=setup();
const ingrained=readV2Snapshot({...turnStart,combatants:turnStart.combatants.map(p=>p.id==='a'?{...p,currentHP:5,modifiers:[{kind:'ingrain',amount:1,dc:0,expiresRound:Number.MAX_SAFE_INTEGER,expiresOnTurn:true}]}:p)});
const turnPending=applyV2Combat(ingrained,ingrained.version,{action:'end-turn',actorId:'a'}, {registry,selectMoveReaction:offer=>offer.moveIds.includes('heal-block')?'heal-block':undefined},[6]).result.state;
assert.equal(turnPending.pendingMoveReaction.command.action,'end-turn');
assert.equal(turnPending.pendingMoveReaction.offer.actorId,'b');
const turnBlocked=applyV2Combat(turnPending,turnPending.version,{action:'move-reaction',actorId:'b',moveId:'heal-block'}, {registry}).result.state;
assert.equal(actor(turnBlocked,'a').currentHP,5);
assert.equal(actor(turnBlocked,'b').pokemon.learnedMoves[0].pp.remaining,2);
console.log('Heal Block trainer potion and Ingrain: saved reaction windows, prevention, decline, costs and deterministic replay PASS');
