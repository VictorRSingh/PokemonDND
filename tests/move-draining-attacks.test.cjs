'use strict';
const assert = require('node:assert/strict');
const { create, command, summary } = require('../scripts/move-sandbox.cjs');

// Independent damage dice from public/data/move_list.json, in level order.
const moves = [
  ['absorb', ['1d4', '2d4', '1d12', '4d4'], 5, 'psyduck', 2],
  ['mega-drain', ['1d6', '1d12', '2d8', '4d6'], 50, 'psyduck', 2],
  ['giga-drain', ['2d6', '2d8', '2d12', '6d6'], 50, 'psyduck', 2],
  ['drain-punch', ['1d12', '2d8', '2d12', '6d6'], 5, 'psyduck', 1],
  ['draining-kiss', ['1d8', '2d6', '4d4', '3d10'], 5, 'psyduck', 1],
  ['horn-leech', ['1d12', '2d8', '2d12', '6d6'], 5, 'psyduck', 2],
  ['leech-life', ['2d6', '2d8', '4d6', '6d6'], 5, 'psyduck', 1],
];

for (const [moveId, tiers, range, targetSpecies, multiplier] of moves) {
  const attack = { action: 'attack', actorId: 'a', targetId: 'b', moveId };
  for (const [band, level] of [1, 5, 10, 17].entries()) {
    const [count, sides] = tiers[band].split('d').map(Number);
    const fixture = {
      rules: { battlefield: 'grid' },
      a: { species: 'eevee', level, hp: 30, position: { x: -20, y: 0, elevation: 0 }, scores: { str: 14, dex: 14 }, moves: [{ id: moveId, pp: 3 }] },
      b: { species: targetSpecies, position: { x: range - 20, y: 0, elevation: 0 } },
    };
    const initial = create(fixture);
    const faces = [15, ...Array(count).fill(sides)];
    const hit = summary(command(initial, attack, { faces }).result.state);
    const damage = (count * sides + 2) * multiplier;
    assert.equal(hit.pokemon.b.hp, 200 - damage, moveId + ' damage at level ' + level);
    assert.equal(hit.pokemon.a.hp, 30 + Math.floor(damage / 2), moveId + ' healing at level ' + level);
    assert.equal(hit.pokemon.a.pp[moveId], 2);
    assert.equal(hit.turn.resources.actionAvailable, false);

    if (band !== 0) continue;
    const miss = summary(command(initial, attack, { faces: [1] }).result.state);
    assert.equal(miss.pokemon.a.hp, 30);
    assert.equal(miss.pokemon.b.hp, 200);
    assert.equal(miss.pokemon.a.pp[moveId], 2);
    assert.equal(miss.turn.resources.actionAvailable, false);

    const distant = create({ ...fixture, b: { ...fixture.b, position: { x: range - 15, y: 0, elevation: 0 } } });
    assert.throws(() => command(distant, attack, { faces }), /Target out of range/);

    const overkill = create({ ...fixture, b: { ...fixture.b, hp: 3 } });
    const faint = summary(command(overkill, attack, { faces }).result.state);
    assert.equal(faint.pokemon.a.hp, 31, moveId + ' rounds down and caps healing by damage dealt');
    assert.equal(faint.pokemon.b.hp, 0);

    const nearlyFull = create({ ...fixture, a: { ...fixture.a, hp: 199 } });
    assert.equal(summary(command(nearlyFull, attack, { faces }).result.state).pokemon.a.hp, 200);
  }
}

console.log('Absorb, Mega Drain, Giga Drain, Drain Punch, Draining Kiss, Horn Leech and Leech Life: exact scaling, damage and drain, range, miss, cost, cap and replay PASS');
