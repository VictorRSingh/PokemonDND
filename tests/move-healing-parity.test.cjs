'use strict';
const assert = require('node:assert/strict');
const { create, command, summary } = require('../scripts/move-sandbox.cjs');

const attack = (state, moveId, targetId, faces = []) =>
  command(state, { action: 'attack', actorId: 'a', targetId, moveId }, { faces }).result.state;
const end = (state, actorId, faces = []) =>
  command(state, { action: 'end-turn', actorId }, { faces }).result.state;

// Dice and targeting from the individually pinned entries in public/data/move_list.json.
const healing = [
  ['heal-order', 'a', ['4d4', '3d6', '5d6', '8d6']],
  ['heal-pulse', 'b', ['4d4', '2d12', '4d8', '8d6']],
  ['milk-drink', 'c', ['2d6', '3d6', '5d6', '8d6']],
  ['moonlight', 'a', ['2d6', '3d6', '5d6', '8d6']],
  ['morning-sun', 'a', ['2d6', '3d6', '4d6', '5d6']],
  ['recover', 'b', ['1d6', '2d6', '4d6', '6d6']],
  ['rest', 'a', ['4d6', '6d6', '8d6', '8d10']],
  ['soft-boiled', 'b', ['2d6', '4d6', '6d6', '8d6']],
  ['synthesis', 'a', ['2d6', '4d6', '6d6', '8d6']],
];

for (const [moveId, targetId, dice] of healing) {
  for (const [band, level] of [1, 5, 10, 17].entries()) {
    const [count, sides] = dice[band].split('d').map(Number);
    const fixture = {
      rules: { battlefield: 'grid', activePokemonLimit: 3 },
      a: { level, hp: 40, scores: { con: 14, wis: 14, cha: 14 }, moves: [{ id: moveId, pp: 3 }] },
      b: { hp: 40, position: { x: 30, y: 0, elevation: 0 } },
      extra: [{ id: 'c', side: 0, spec: { hp: 40, position: { x: 10, y: 0, elevation: 0 } } }],
      initiative: [20, 1, 10],
    };
    const initial = create(fixture);
    const faces = Array(count).fill(sides);
    const healed = summary(attack(initial, moveId, targetId, faces));
    for (const id of ['a', 'b', 'c']) {
      assert.equal(healed.pokemon[id].hp, id === targetId ? 40 + count * sides + 2 : 40, moveId + ' tier ' + level);
    }
    assert.equal(healed.pokemon.a.pp[moveId], 2);
    assert.equal(healed.turn.resources.actionAvailable, false);
    if (moveId === 'rest') assert.deepEqual(healed.pokemon.a.volatile, ['asleep']);

    if (band !== 0) continue;
    if (moveId === 'heal-pulse') assert.throws(() => attack(initial, moveId, 'a'), /No eligible target/);
    if (moveId === 'milk-drink') assert.throws(() => attack(initial, moveId, 'b'), /No eligible target/);
    if (targetId === 'a') assert.throws(() => attack(initial, moveId, 'b'), /No eligible target/);
    if (targetId === 'b') {
      const distant = create({ ...fixture, b: { ...fixture.b, position: { x: 35, y: 0, elevation: 0 } } });
      assert.throws(() => attack(distant, moveId, 'b'), /Target out of range/);
    }
  }
}

for (const [band, level] of [1, 5, 10, 17].entries()) {
  let state = create({ a: { level, hp: 30, moves: [{ id: 'aqua-ring', pp: 3 }] } });
  state = attack(state, 'aqua-ring', 'a');
  assert.equal(summary(state).pokemon.a.hp, 30);
  assert.equal(summary(state).pokemon.a.pp['aqua-ring'], 2);
  assert.equal(summary(state).turn.resources.actionAvailable, true);
  assert.equal(summary(state).turn.resources.bonusActionAvailable, false);
  state = end(state, 'a');
  assert.equal(summary(state).pokemon.a.hp, 30 + [2, 3, 4, 6][band]);
  state = end(state, 'b');
  const before = summary(state).pokemon.a.hp;
  state = command(state, { action: 'end-concentration', actorId: 'a' }).result.state;
  assert.equal(summary(end(state, 'a')).pokemon.a.hp, before);

  const [count, sides] = ['3d8', '5d6', '4d12', '8d8'][band].split('d').map(Number);
  state = create({ a: { level, scores: { wis: 14 }, moves: [{ id: 'wish', pp: 3 }] }, b: { hp: 40 } });
  state = attack(state, 'wish', 'b');
  assert.equal(summary(state).pokemon.a.pp.wish, 2);
  assert.equal(summary(state).turn.resources.actionAvailable, false);
  state = end(end(state, 'a'), 'b');
  assert.equal(summary(state).pokemon.b.hp, 40);
  state = end(state, 'a', Array(count).fill(sides));
  assert.equal(summary(state).pokemon.b.hp, 40 + count * sides + 2);
  assert.equal(summary(state).pokemon.a.modifiers.some(effect => effect.kind === 'wish'), false);
}

const statuses = {
  volatile: [{ kind: 'confused', sourceId: 'a', appliedRound: 1, remainingRounds: 3 }],
  nonvolatile: { kind: 'poisoned', sourceId: 'a', appliedRound: 1 },
};
const purify = create({ a: { level: 5, hp: 40, moves: ['purify'] }, b: statuses });
const purified = summary(attack(purify, 'purify', 'b'));
assert.equal(purified.pokemon.a.hp, 50);
assert.deepEqual(purified.pokemon.b.volatile, []);
assert.equal(purified.pokemon.b.nonvolatile, null);
assert.throws(() => attack(purify, 'purify', 'a'), /No eligible target/);
assert.equal(summary(attack(create({ a: { hp: 40, moves: ['purify'] } }), 'purify', 'b')).pokemon.a.hp, 40);

for (const kind of ['burned', 'paralyzed', 'poisoned', 'frozen']) {
  const state = create({
    ...(kind === 'paralyzed' ? { initiative: [20, 1, 4] } : {}),
    a: { moves: ['refresh'], nonvolatile: { kind, sourceId: 'b', appliedRound: 1, ...(kind === 'frozen' ? { sourceLevel: 1 } : {}) } },
  });
  if (kind === 'frozen') {
    assert.throws(() => attack(state, 'refresh', 'a'), /Incapacitated/);
  } else {
    assert.equal(summary(attack(state, 'refresh', 'a')).pokemon.a.nonvolatile, null);
  }
}

console.log('Healing parity: nine immediate heals, Aqua Ring, Wish, Purify and Refresh verified through exact V2 outcomes and replay');
