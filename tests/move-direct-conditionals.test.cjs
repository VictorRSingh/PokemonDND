const assert = require('node:assert/strict');
const {create, command} = require('../scripts/move-sandbox.cjs');

const scores = {str:14, dex:14, con:14, int:14, wis:14, cha:14};
const status = kind => ({kind, sourceId:'a', appliedRound:1});
const get = (state, id) => state.combatants.find(p => p.id === id);
let checks = 0;

function check(id, level, expression, cases) {
 const [count, sides] = expression.split('d').map(Number);
 for (const {a, b, dice = 1, move = 1, factor = 1, attack = [18], woke, ailment} of cases) {
  const state = create({
   startPolicy:'max',
   a:{level, scores, moves:[{id, pp:2}], ...a},
   b:{species:'squirtle', ...b}
  });
  const input = {action:'attack', actorId:'a', targetId:'b', moveId:id};
  const faces = [...attack, ...Array(count * dice).fill(3)];
  const hit = command(state, input, {faces}).result;
  const damage = hit.events.attackBreakdown.damage;
  assert.deepEqual(damage.rolls[0].faces, faces.slice(attack.length), id);
  assert.equal(damage.rolls[0].sides, sides, id);
  assert.equal(damage.rolls[0].modifier, 2 * move, id);
  assert.equal(damage.final, Math.floor((count * dice * 3 + 2 * move) * factor), id);
  assert.equal(get(hit.state, 'a').pokemon.learnedMoves[0].pp.remaining, 1, id);
  assert.equal(hit.state.turn.resources.actionAvailable, false, id);
  if (woke) assert(!get(hit.state, 'b').volatile.some(x => x.kind === 'asleep'), id);
  if (ailment) assert.equal(get(hit.state, 'b').nonvolatile?.kind, ailment, id);
  checks++;
 }
}

for (const [tier, level] of [1, 5, 10, 17].entries()) {
 const cases = [
  ['acrobatics', ['3d6','3d8','6d6','7d8'], [{}, {a:{heldItemId:'oran-berry'}, factor:0.5}]],
  ['brine', ['1d10','2d8','5d4','4d8'], [99,100,101].map(hp =>
   ({b:{species:'rattata', hp}, factor:hp < 100 ? 2 : 1}))],
  ['water-spout', ['3d8','5d6','4d12','8d8'], [99,100,101].map(hp =>
   ({a:{hp}, b:{species:'rattata'}, factor:hp < 100 ? 0.5 : 1}))],
  ['wring-out', ['3d8','5d6','4d12','8d8'], [99,100,101].map(hp =>
   ({b:{hp}, move:hp >= 100 ? 2 : 1}))],
  ['flail', ['1d6','1d10','2d8','5d4'], [19,20,21,99,100].map(hp =>
   ({a:{hp}, factor:hp <= 20 ? 3 : hp < 100 ? 2 : 1}))],
  ['reversal', ['1d6','1d12','2d8','4d6'], [19,20,21,99,100].map(hp =>
   ({a:{hp}, factor:hp <= 20 ? 3 : hp < 100 ? 2 : 1}))],
  ['gyro-ball', ['1d6','1d12','2d8','4d6'], [13,14,15].map(dex =>
   ({b:{species:'rattata', scores:{dex}}, dice:dex > 14 ? 2 : 1}))],
  ['facade', ['1d12','2d8','2d12','6d6'], [
   {}, {a:{nonvolatile:status('paralyzed')}, dice:2},
   {a:{nonvolatile:status('poisoned')}, dice:2, attack:[18,18]}
  ]],
  ['hex', ['1d10','2d8','5d4','4d8'], [
   {}, {b:{nonvolatile:status('poisoned')}, move:2},
   {b:{volatile:[status('confused')]}, move:2}
  ]],
  ['smelling-salts', ['1d8','2d6','2d12','3d10'], [
   {}, {b:{nonvolatile:status('paralyzed')}, dice:2, ailment:'paralyzed'}
  ]],
  ['venoshock', ['1d10','2d6','2d12','3d10'], [
   {}, {b:{nonvolatile:status('poisoned')}, dice:2, ailment:'poisoned'}
  ]],
  ['wake-up-slap', ['1d12','2d8','2d12','6d6'], [
   {}, {b:{volatile:[{...status('asleep'), remainingRounds:3}]}, move:2, woke:true, attack:[18,18]}
  ]]
 ];
 for (const [id, expressions, inputs] of cases) check(id, level, expressions[tier], inputs);
}

const facade = create({
 a:{scores, moves:['facade'], nonvolatile:status('burned')},
 b:{species:'squirtle'}
});
const burned = command(facade, {action:'attack', actorId:'a', targetId:'b', moveId:'facade'},
 {faces:[18, 3, 4, 1, 2]}).result.events.attackBreakdown.damage;
assert.deepEqual(burned.rolls.map(roll => roll.faces), [[3,4], [1,2]]);
assert.equal(burned.final, 5);
console.log(`Direct conditionals PASS (${checks + 1} replayed damage cases)`);
