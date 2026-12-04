const assert = require('node:assert/strict');
const {create, command} = require('../scripts/move-sandbox.cjs');
const {substituteHP} = require('../src/engine/core/substitute.ts');

const position = x => ({x, y:0, elevation:0});
const phase = moveId => ({kind:'phase-charge', moveId, amount:0, expiresRound:2, expiresOnTurn:true, expiresAtEnd:true});
const modifier = (kind, fields = {}) => ({kind, expiresRound:10, ...fields});
const get = (state, id) => state.combatants.find(p => p.id === id);
const tiers = [1,5,10,17];
const launch = (state, moveId, faces) => command(state, {action:'attack', actorId:'a', targetId:'b', moveId}, {faces});
const ready = (id, level, b = {}, x = 0) => create({a:{level, moves:[{id, pp:2}], position:position(x)}, b});

function checkHit(result, dice, sides) {
 const {accuracy, damage} = result.events.attackBreakdown;
 assert(accuracy.hit);
 assert.equal(damage.rolls[0].faces.length, dice);
 assert.equal(damage.rolls[0].sides, sides);
 assert.equal(get(result.state, 'a').pokemon.learnedMoves[0].pp.remaining, 1);
 assert.equal(result.state.turn.resources.actionAvailable, false);
}

const guaranteed = [
 ['aerial-ace',5], ['aura-sphere',30], ['magical-leaf',30],
 ['magnet-bomb',60], ['shadow-punch',5,['1d4','2d4','1d12','4d4']], ['smart-strike',5]
];
for (const [id, range, expressions = ['1d6','1d10','2d8','5d4']] of guaranteed) {
 for (const [tier, level] of tiers.entries()) {
  const [dice, sides] = expressions[tier].split('d').map(Number);
  const origin = -30;
  const target = {ac:30, position:position(origin + range)};
  const hit = launch(ready(id, level, target, origin), id, Array(dice).fill(3));
  checkHit(hit.result, dice, sides);
  assert.deepEqual(hit.result.events.attackBreakdown.accuracy.rolls, []);
  assert.equal(hit.result.events.attackBreakdown.automaticHit, true);
  assert.equal(hit.rolls.length, dice);
  for (const stage of ['fly', 'dig', 'bounce', 'dive', 'phantom-force', 'shadow-force']) {
   assert.throws(() => launch(ready(id, level, {...target, modifiers:[phase(stage)]}, origin), id, []),
    /eligible target|Invalid move target/);
  }
  assert.throws(() => launch(ready(id, level, {...target, position:position(origin + range + 5)}, origin), id, []),
   /range|eligible target/i);
 }
}
const immune = launch(ready('shadow-punch', 1, {species:'rattata'}), 'shadow-punch', [4]).result;
assert(immune.events.attackBreakdown.automaticHit);
assert.equal(immune.events.attackBreakdown.damage.final, 0);

const critical = [
 ['attack-order',19,['2d8','2d10','3d10','4d12']],
 ['crabhammer',19,['2d8','2d10','3d10','4d12']],
 ['cross-chop',19,['4d4','2d12','4d8','8d6']],
 ['drill-peck',19,['2d6','2d8','4d6','6d6']],
 ['drill-run',19,['2d6','2d8','4d6','6d6']],
 ['frost-breath',16,['1d12','2d8','2d12','6d6']],
 ['leaf-blade',19,['2d8','2d10','3d10','4d12']],
 ['shadow-claw',19,['1d12','2d8','2d12','6d6']]
];
for (const [id, threshold, expressions] of critical) {
 for (const [tier, level] of tiers.entries()) {
  const [dice, sides] = expressions[tier].split('d').map(Number);
  const state = ready(id, level);
  for (const face of [threshold - 1, threshold, 20]) {
   const criticalHit = face >= threshold;
   const count = dice * (criticalHit ? 2 : 1);
   const {result} = launch(state, id, [face, ...Array(count).fill(3)]);
   checkHit(result, count, sides);
   assert.equal(result.events.attackBreakdown.accuracy.critical, criticalHit);
  }
  const miss = launch(state, id, [1]).result.events.attackBreakdown;
  assert.equal(miss.accuracy.hit, false);
  assert.equal(miss.damage, undefined);
 }
}

for (const [id, expressions] of [
 ['chip-away',['1d12','2d8','2d12','6d6']], ['sacred-sword',['2d8','2d10','3d10','4d12']],
 ['secret-sword',['3d10','2d8','4d6','6d6']]
]) {
 for (const [tier, level] of tiers.entries()) {
  const [dice, sides] = expressions[tier].split('d').map(Number);
  const boosts = [modifier('harden',{amount:5}), modifier('bulk-up-ac'), modifier('persistent-ac-penalty',{amount:2})];
  const state = ready(id, level, {ac:16, modifiers:boosts});
  const {result} = launch(state, id, [13, ...Array(dice).fill(3)]);
  checkHit(result, dice, sides);
  assert.equal(result.events.attackBreakdown.accuracy.ac, 14);
  assert.equal(launch(state, id, [1]).result.events.attackBreakdown.accuracy.hit, false);
 }
}

for (const id of ['false-swipe','hold-back']) {
 for (const [tier, level] of tiers.entries()) {
  const [dice, sides] = ['1d6','1d12','2d8','4d6'][tier].split('d').map(Number);
  for (const [hp,tempHP,remaining] of [[2,0,1], [1,2,1], [200,2,202-dice*3]]) {
   const {result} = launch(ready(id, level, {hp,tempHP}), id, [18, ...Array(dice).fill(3)]);
   checkHit(result, dice, sides);
   assert.equal(get(result.state, 'b').currentHP, remaining);
   assert.equal(get(result.state, 'b').temporaryHP, 0);
  }
  const lowHP = ready(id, level, {hp:1, tempHP:1});
  const shielded = {...lowHP, combatants:lowHP.combatants.map(p => p.id === 'b'
   ? {...p, substituteAttempted:true, modifiers:[modifier('substitute',{amount:2})]} : p)};
  const {result} = launch(shielded, id, [18, ...Array(dice).fill(3)]);
  const target = get(result.state, 'b');
  assert.equal(substituteHP(target), 0, id);
  assert.equal(target.temporaryHP, 0, id);
  assert.equal(target.currentHP, 1, id);
 }
}
console.log('Direct accuracy PASS (six guaranteed-hit, eight critical-range, three AC-bypass, two nonlethal moves at four tiers)');

for (const [tier, level] of tiers.entries()) {
 const [dice, sides] = ['4d4','2d12','4d8','8d6'][tier].split('d').map(Number);
 const state = ready('egg-bomb', level, {ac:14, position:position(30)}, -30);
 const critical = launch(state, 'egg-bomb', [20, ...Array(dice * 2).fill(2)]);
 checkHit(critical.result, dice * 2, sides);
 assert.equal(critical.result.events.attackBreakdown.damage.final, dice * 4);
 const missed = launch(state, 'egg-bomb', [1]);
 assert.equal(missed.result.events.attackBreakdown.damage, undefined);
 assert.equal(get(missed.result.state, 'a').pokemon.learnedMoves[0].pp.remaining, 1);
}
console.log('Egg Bomb PASS (four level tiers, ranged attack, critical dice, PP, miss and replay)');
