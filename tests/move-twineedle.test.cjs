const assert = require('node:assert/strict');
const { create, command } = require('../scripts/move-sandbox.cjs');

const actor = (state, id) => state.combatants.find(c => c.id === id);

function useTwineedle(level, seed, ac = 1) {
  const state = create({
    seed,
    a: { moves: ['twineedle'], level, scores: { dex: 18 } },
    b: { ac },
  });
  return command(state, {
    action: 'attack', actorId: 'a', targetId: 'b', targetIds: ['b', 'b'], moveId: 'twineedle',
  }, { policy: 'seeded' }).result;
}

// Each projectile is a separate ranged attack and can independently deliver the status rider.
for (const [seed, attackIndex, natural] of [[18, 0, 19], [37, 0, 20], [42, 1, 19], [111, 1, 20]]) {
  const result = useTwineedle(1, seed);
  const attacks = result.events.attackBreakdown.targetResults;
  assert.equal(attacks.length, 2, 'Twineedle makes two attack rolls');
  assert(attacks.every(attack => Number.isInteger(attack.natural)), 'both projectiles make individual attack rolls');
  assert.equal(attacks[attackIndex].natural, natural, 'natural roll belongs to selected projectile');
  assert.equal(actor(result.state, 'b').nonvolatile?.kind, 'poisoned', `attack ${attackIndex + 1} natural ${natural} poisons`);
}

// The catalog says the rider keys off the natural roll, even when that attack misses.
const miss = useTwineedle(1, 18, 99);
assert.equal(miss.events.attackBreakdown.targetResults[0].hit, false, 'natural 19 misses high AC');
assert.equal(actor(miss.state, 'b').nonvolatile?.kind, 'poisoned', 'natural 19 poisons even on a miss');

for (const [level, dice, sides] of [[1, 1, 4], [5, 2, 4], [10, 1, 12], [17, 4, 4]]) {
  const result = useTwineedle(level, 18);
  const damageRoll = result.events.attackBreakdown.damage.rolls[0];
  assert.equal(damageRoll.faces.length, dice, `level ${level} uses ${dice} damage dice`);
  assert.equal(damageRoll.sides, sides, `level ${level} uses d${sides}`);
}

console.log('Twineedle: two ranged attacks, natural 19/20 poison on either attack including a miss, and four level dice tiers PASS');
