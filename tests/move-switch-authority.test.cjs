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

const switched=command(setup,{action:'attack',actorId:'a',targetId:'b',moveId:'u-turn'},{policy:'hit'});
assert.equal(actor(switched.result.state,'a').deployment,'recalled');
assert.equal(actor(switched.result.state,'c').deployment,'active');
assert.equal(actor(switched.result.state,'d').deployment,'recalled');
assert.equal(actor(switched.result.state,'a').pokemon.learnedMoves[0].pp.remaining,2);
assert.notEqual(switched.result.state.initiative[switched.result.state.turn.slotIndex].id,'a','the switching turn is settled');
assert(switched.result.events.entries.some(entry=>entry.actorId==='c'));
console.log('Switch authority: invalid reserve rejection, ownership denial, U-Turn PP/action, deterministic reserve selection and replay PASS');
