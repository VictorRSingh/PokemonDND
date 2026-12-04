'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { create, command, registry, summary } = require('../scripts/move-sandbox.cjs');
const { getMoveStats } = require('../src/engine/core/move-power.ts');
const { battleMoveRange } = require('../src/engine/core/battle.ts');

const source = require('../public/data/move_list.json').find(move => move.name === 'Struggle');
const pin = require('../docs/implementation/move-capability-audit.json').catalog.find(move => move.id === 'struggle');
assert(source && pin);
assert.equal(crypto.createHash('sha256').update(JSON.stringify(source)).digest('hex'), pin.sourceHash);
assert.match(source.description, /known by all Pokémon, and can be\s+used at any time/i);

for (const [position, range] of [[5, 60], [40, 60]]) {
  const initial = create({
    rules: { battlefield: 'grid' },
    a: { species: 'machop', level: 5, scores: { str: 20 }, moves: [], position: { x: 0, y: 0, elevation: 0 } },
    b: { species: 'squirtle', maxHP: 1000, position: { x: position, y: 0, elevation: 0 } },
  });
  const actor = initial.combatants.find(p => p.id === 'a');
  assert.equal(battleMoveRange(registry, actor, 'struggle'), 60);
  const result = command(initial, { action: 'attack', actorId: 'a', targetId: 'b', moveId: 'struggle' }, { faces: [20] });
  const stats = getMoveStats(actor.level, actor.abilityScores, registry.getMove('struggle').movePower, registry.getSpecies('machop').types, 'typeless');
  assert.equal(result.result.events.attackBreakdown.fixedDamage, 2 + stats.modifier);
  assert.equal(summary(result.result.state).pokemon.b.hp, 1000 - 2 - stats.modifier);
  assert.equal(summary(result.result.state).turn.resources.actionAvailable, false);
  assert.equal(summary(result.result.state).pokemon.a.pp.struggle, undefined);
  assert.equal(summary(result.result.state).pokemon.a.pp.tackle, undefined);
  const miss = command(initial, { action: 'attack', actorId: 'a', targetId: 'b', moveId: 'struggle' }, { faces: [1] });
  assert.equal(miss.result.events.attackBreakdown.accuracy.hit, false);
  assert.equal(summary(miss.result.state).pokemon.b.hp, 1000);
}

console.log('Struggle: pinned always-available rule, no known moves/PP, melee and 60-foot range, 2 + MOVE damage, miss and replay PASS');
