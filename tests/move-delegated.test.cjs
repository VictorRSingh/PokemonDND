'use strict';
const assert=require('node:assert/strict');
const {create,command,registry}=require('../scripts/move-sandbox.cjs');
const {naturePowerMove,naturePowerTerrains}=require('../src/engine/core/delegated-moves.ts');
const get=(s,id)=>s.combatants.find(c=>c.id===id);
const cast=(s,moveId,faces,extra={})=>command(s,{action:'attack',actorId:'a',targetId:'b',moveId,...extra},{faces,policy:'seeded'}).result;
assert.deepEqual(Object.values(naturePowerTerrains),['swift','earthquake','fire-blast','shadow-ball','rock-slide','stun-spore','razor-leaf','bubble-beam','surf','hydro-pump']);
for(const [terrain,move] of Object.entries(naturePowerTerrains)){assert.equal(naturePowerMove(terrain),move);assert.ok(registry.getMove(move));}
assert.throws(()=>naturePowerMove('constructor'),/DM-approved/);
const n=create({a:{species:'machop',moves:['nature-power']},b:{species:'machop'}});
assert.throws(()=>cast(n,'nature-power',[]),/DM-approved/);
const nr=cast(n,'nature-power',[19,6,6],{buffChoice:'cave'});assert.ok(get(nr.state,'b').currentHP<get(n,'b').currentHP);assert.equal(get(nr.state,'a').pokemon.learnedMoves[0].pp.remaining,9);assert.equal(nr.state.turn.resources.actionAvailable,false);
const asleep={kind:'asleep',sourceId:'b',appliedRound:1,remainingRounds:3};
const s=create({a:{species:'machop',moves:['sleep-talk','tackle','water-gun'],volatile:[asleep]},b:{species:'machop'}});
const r=cast(s,'sleep-talk',[1,19,6]);assert.equal(get(r.state,'b').currentHP,get(s,'b').currentHP-6);assert.equal(get(r.state,'a').pokemon.learnedMoves[0].pp.remaining,4);assert.deepEqual(get(r.state,'a').pokemon.learnedMoves.slice(1),get(s,'a').pokemon.learnedMoves.slice(1));assert.ok(get(r.state,'a').volatile.some(m=>m.kind==='asleep'));assert.equal(r.state.turn.resources.actionAvailable,false);
const second=cast(s,'sleep-talk',[2,19,6]);assert.match(second.message,/Water Gun/);
const awake=create({a:{moves:['sleep-talk','tackle']},b:{}});assert.throws(()=>cast(awake,'sleep-talk',[]),/sleeping Pokémon/);
const empty=create({a:{moves:['sleep-talk'],volatile:[asleep]},b:{}});const fail=cast(empty,'sleep-talk',[]);assert.match(fail.message,/no eligible move/);assert.equal(get(fail.state,'a').pokemon.learnedMoves[0].pp.remaining,4);assert.equal(fail.state.turn.resources.actionAvailable,false);
console.log('Nature Power and Sleep Talk: handbook terrain mappings, delegated execution, random selection, sleep preservation, resource cost, native PP, failure and replay PASS');
