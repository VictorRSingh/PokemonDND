'use strict';
const assert = require('node:assert/strict');
const { create, command, summary } = require('../scripts/move-sandbox.cjs');
const { effectiveSpeed, effectiveAC } = require('../src/engine/core/defensive-effects.ts');
const { battleView } = require('../src/engine/core/v2/turns.ts');

const actor = (state, id = 'a') => state.combatants.find(combatant => combatant.id === id);
const move = (state, actorId, moveId, targetId = actorId, faces = []) =>
  command(state, { action: 'attack', actorId, targetId, moveId }, { faces }).result.state;
const end = (state, actorId) => command(state, { action: 'end-turn', actorId }).result.state;

for (const [level, sides] of [[1, 4], [5, 6], [10, 10], [17, 12]]) {
  const initial = create({
    a: { level, moves: ['harden'], scores: { con: 12 }, modifiers: [{ kind: 'curse', amount: 1, targetId: 'a', expiresRound: 10 }] },
  });
  const hardened = move(initial, 'a', 'harden', 'a', [sides]);
  assert.equal(actor(hardened).modifiers.find(mod => mod.kind === 'harden').amount, sides + 2);
  assert.equal(summary(hardened).turn.resources.bonusActionAvailable, false);
  assert.equal(summary(hardened).turn.resources.actionAvailable, true);
  assert.equal(actor(end(end(hardened, 'a'), 'b')).modifiers.some(mod => mod.kind === 'harden'), false);
}

for (const level of [1, 5, 10, 17]) {
  const initial = create({
    a: { species: 'squirtle', level, scores: { con: 20 }, moves: [{ id: 'acid-armor', pp: 3 }] },
    b: { species: 'eevee', moves: ['tackle', 'water-gun'] },
  });
  const shielded = move(initial, 'a', 'acid-armor');
  assert.equal(summary(shielded).pokemon.a.ac, 12);
  assert.equal(summary(shielded).pokemon.a.pp['acid-armor'], 2);
  const opposingTurn = end(shielded, 'a');
  const dice = Array(level >= 10 ? 2 : 1).fill(6);
  assert.equal(actor(move(opposingTurn, 'b', 'tackle', 'a', [19, 4, 20, 1, ...dice]), 'b').currentHP, 200 - dice.length * 6);
  assert.equal(actor(move(opposingTurn, 'b', 'tackle', 'a', [19, 4, 20, 20]), 'b').currentHP, 200);
  assert.equal(actor(move(opposingTurn, 'b', 'tackle', 'a', [1]), 'b').currentHP, 200);
  assert.equal(actor(move(opposingTurn, 'b', 'water-gun', 'a', [19, 4, 20]), 'b').currentHP, 200);

  const steel = {
    ...opposingTurn,
    combatants: opposingTurn.combatants.map(p => p.id === 'b'
      ? { ...p, modifiers: [{ kind: 'type-shift', types: ['steel'], expiresRound: 10 }] } : p),
  };
  assert.equal(actor(move(steel, 'b', 'tackle', 'a', [19, 4, 20, 1, ...dice]), 'b').currentHP, 200);
}

for (const [id, expectedAc, expectedSpeed, rounds] of [
  ['defense-curl', 14, 20, 1],
  ['iron-defense', 16, 20, 1],
  ['rock-polish', 12, 40, 3],
]) {
  const initial = create({ a: { speed: { walking: 20 }, moves: [{ id, pp: 3 }] } });
  let state = move(initial, 'a', id);
  assert.equal(summary(state).pokemon.a.ac, expectedAc);
  assert.equal(summary(state).turn.movement.a, expectedSpeed);
  assert.equal(summary(state).pokemon.a.pp[id], 2);
  assert.equal(summary(state).turn.resources.actionAvailable, false);
  for (let round = 0; round < rounds; round++) state = end(end(state, 'a'), 'b');
  assert.equal(summary(state).pokemon.a.ac, 10);
  assert.equal(summary(state).turn.movement.a, 20);
}

let fast = create({ a: { speed: { walking: 20 }, moves: [{ id: 'autotomize', pp: 5 }] } });
for (const speed of [30, 40, 50, 50]) {
  fast = move(fast, 'a', 'autotomize');
  assert.equal(summary(fast).turn.movement.a, speed);
  fast = end(end(fast, 'a'), 'b');
}
while (fast.round < 11) fast = end(end(fast, 'a'), 'b');
assert.equal(summary(fast).turn.movement.a, 40, 'oldest speed stack expires first');

const agility = move(create({
  a: { speed: { walking: 20, swimming: 15, flying: 25, climbing: 10 }, moves: ['agility'] },
}), 'a', 'agility');
assert.equal(summary(agility).turn.resources.bonusActionAvailable, false);
for (const [mode, speed] of Object.entries({ walking: 40, swimming: 35, flying: 45, climbing: 30 })) {
  assert.equal(effectiveSpeed(actor(agility), mode, battleView(agility)), speed);
}

for (const [id, bonus] of [['cotton-guard', 2], ['minimize', 2], ['defend-order', 4]]) {
  let state = move(create({ a: { level: 17, moves: [id] } }), 'a', id);
  assert.equal(summary(state).pokemon.a.ac, 10 + bonus);
  state = command(state, { action: 'end-concentration', actorId: 'a' }).result.state;
  assert.equal(summary(state).pokemon.a.ac, 10);
}

let barrier = move(create({
  a: { moves: ['barrier'] },
  extra: [
    { id: 'c', side: 0, spec: { position: { x: 0, y: 5, elevation: 0 } } },
    { id: 'd', side: 0, spec: { position: { x: 0, y: 10, elevation: 0 } } },
  ],
  initiative: [20, 1, 10, 5],
  rules: { battlefield: 'grid', activePokemonLimit: 3 },
}), 'a', 'barrier');
assert.deepEqual(['a', 'b', 'c', 'd'].map(id => effectiveAC(actor(barrier, id), battleView(barrier))), [12, 10, 12, 10]);

console.log('Defensive parity: Harden, Acid Armor, Defense Curl, Iron Defense, Rock Polish, Autotomize, Agility, Cotton Guard, Minimize, Defend Order and Barrier PASS');
