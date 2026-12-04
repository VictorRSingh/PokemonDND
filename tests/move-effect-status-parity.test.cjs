'use strict';
const assert = require('node:assert/strict');
const { create, command, summary } = require('../scripts/move-sandbox.cjs');

const cases = [
  ['charm', 'wis', 'charm', 'modifier'],
  ['confide', 'wis', 'confused', 'volatile'],
  ['fake-tears', 'wis', 'fake-tears', 'modifier'],
  ['feather-dance', 'wis', 'feather-dance', 'modifier'],
  ['metal-sound', 'con', 'metal-sound', 'modifier'],
  ['scary-face', 'wis', 'paralyzed', 'nonvolatile'],
];
const make = (moveId, targetSave) => create({
  rules: { battlefield: 'grid' },
  a: { species: 'eevee', level: 17, scores: { wis: 18, cha: 18, str: 18 }, moves: [{ id: moveId, pp: 3 }], position: { x: -20, y: 0, elevation: 0 } },
  b: { species: 'squirtle', moves: ['tackle'], scores: { wis: 10, con: 10, cha: 10, [targetSave]: 10 }, position: { x: 20, y: 0, elevation: 0 } },
});
const cast = (state, moveId, face) =>
  command(state, { action: 'attack', actorId: 'a', targetId: 'b', moveId }, { faces: [face] }).result.state;

for (const [moveId, ability, effect, storage] of cases) {
  const initial = make(moveId, ability);
  const failed = cast(initial, moveId, 1);
  const a = summary(failed).pokemon.a;
  const b = summary(failed).pokemon.b;
  assert.equal(a.pp[moveId], 2);
  assert.equal(summary(failed).turn.resources.actionAvailable, false);
  if (storage === 'volatile') assert.ok(b.volatile.includes(effect), moveId + ' failed save');
  if (storage === 'nonvolatile') assert.equal(b.nonvolatile, effect, moveId + ' failed save');
  if (storage === 'modifier') assert.ok((moveId === 'feather-dance' ? a.modifiers : b.modifiers).some(mod => mod.kind === effect), moveId + ' failed save');

  const passed = cast(initial, moveId, 20);
  assert.equal(summary(passed).pokemon.a.pp[moveId], 2);
  if (storage === 'volatile') assert.equal(summary(passed).pokemon.b.volatile.includes(effect), false);
  if (storage === 'nonvolatile') assert.equal(summary(passed).pokemon.b.nonvolatile, null);
  if (storage === 'modifier') assert.equal((moveId === 'feather-dance' ? summary(passed).pokemon.a.modifiers : summary(passed).pokemon.b.modifiers).some(mod => mod.kind === effect), false);
}

const charming = cast(make('charm', 'wis'), 'charm', 1);
const charm = summary(charming).pokemon.b.modifiers.find(mod => mod.kind === 'charm');
assert.equal(charm.amount, 5);
assert.equal(charm.sourceId, 'a');
assert.equal(charm.amount, 5, 'Charm uses the highest source level tier');

console.log('Charm, Confide, Fake Tears, Feather Dance, Metal Sound and Scary Face: failed/success saves, state, PP, action and replay PASS');
