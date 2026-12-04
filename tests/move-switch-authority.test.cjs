'use strict';
const assert=require('node:assert/strict');
const {create,command}=require('../scripts/move-sandbox.cjs');
const {authorizeV2}=require('../src/engine/core/v2/access.ts');
const {batonPass}=require('../src/engine/core/baton-pass.ts');

const actor=(state,id)=>state.combatants.find(p=>p.id===id);
const setup=create({
 a:{moves:['u-turn']},
 b:{moves:['tackle']},
 extra:[
  {id:'c',side:0,reserve:true,spec:{moves:['tackle']}},
  {id:'d',side:0,reserve:true,spec:{moves:['tackle']}},
 ],
 initiative:[20,1],
});

const switchCommand={action:'switch',actorId:'a',incomingId:'b'};
const before=JSON.stringify(setup);
assert.throws(()=>command(setup,switchCommand),/Eligible reserve required/);
assert.equal(JSON.stringify(setup),before,'invalid reserve choice leaves snapshot unchanged');
assert.equal(actor(setup,'a').pokemon.learnedMoves[0].pp.remaining,3,'invalid reserve choice spends no PP');
assert.match(authorizeV2(setup,null,{memberId:'another-member',player:true,manager:false,automated:false},
 {action:'switch',actorId:'a',incomingId:'c'}),/ownership/,'a different member cannot switch the active Pokémon');

const concentrating={...actor(setup,'a'),modifiers:[{kind:'calm-mind',sourceId:'a',expiresRound:setup.round+3}]};
const [passedFrom,passedTo]=batonPass(concentrating,actor(setup,'c'),setup.round);
assert.equal(passedFrom.modifiers.some(effect=>effect.kind==='calm-mind'),false);
assert.equal(passedTo.modifiers.some(effect=>effect.kind==='calm-mind'),true,'Baton Pass transfers standalone concentration effects');

const move=command(setup,{action:'attack',actorId:'a',targetId:'b',moveId:'u-turn'},{policy:'hit'});
assert.deepEqual(move.result.state.pendingMoveSwitches,[{targetId:'a',kind:'self'}],
 'V2 pauses for the active Pokémon controller to choose a reserve');
assert.equal(actor(move.result.state,'a').deployment,'active','the outgoing Pokémon remains active until the choice is resolved');
assert.equal(actor(move.result.state,'a').pokemon.learnedMoves[0].pp.remaining,2,'the move spends PP before the reserve choice');
const choice={action:'resolve-move-switch',outgoingId:'a',incomingId:'d'};
const switched=command(move.result.state,choice,{policy:'seeded'});
const replay=command(move.result.state,choice,{policy:'seeded'});
assert.deepEqual(switched.result.state,replay.result.state,'selected reserve and entry initiative replay deterministically');
assert.equal(actor(switched.result.state,'a').deployment,'recalled');
assert.equal(actor(switched.result.state,'c').deployment,'recalled','the unselected reserve stays recalled');
assert.equal(actor(switched.result.state,'d').deployment,'active','the player-selected reserve enters');
assert.equal(actor(switched.result.state,'a').pokemon.learnedMoves[0].pp.remaining,2,'reserve selection spends no additional PP');
assert.notEqual(switched.result.state.initiative[switched.result.state.turn.slotIndex].id,'a','the switching turn is settled');
assert(switched.result.events.entries.some(entry=>entry.actorId==='d'));
console.log('Switch authority: invalid reserve rejection, ownership denial, U-Turn PP/action, deterministic reserve selection and replay PASS');
