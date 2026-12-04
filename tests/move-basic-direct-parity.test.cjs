'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { create, command, registry, summary } = require('../scripts/move-sandbox.cjs');
const { battleMoveRange } = require('../src/engine/core/battle.ts');
const { getMoveStats } = require('../src/engine/core/move-power.ts');
const { typeMultiplier } = require('../src/engine/core/resolution.ts');

const levels = [1, 5, 10, 17];
const ids = [
  'astonish', 'bite', 'confusion', 'cut', 'ember', 'fairy-wind', 'gust', 'lick',
  'low-kick', 'peck', 'poison-sting', 'pound', 'powder-snow', 'scratch', 'spark',
  'tackle', 'thunder-shock', 'vine-whip', 'water-gun', 'wing-attack', 'sky-uppercut',
];
const statusCases = {
  astonish: ['flinched', 15], bite: ['flinched', 19], confusion: ['confused', 15],
  ember: ['burned', 19], lick: ['paralyzed', 18], 'poison-sting': ['poisoned', 18],
  'powder-snow': ['frozen', 18], spark: ['paralyzed', 18],
};
const queue = require('../docs/implementation/move-capability-audit.json').catalog;
const sourceMoves = require('../public/data/move_list.json');
const scores = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

for (const id of ids) {
  const pin = queue.find(move => move.id === id);
  const source = sourceMoves.find(move => move.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') === id);
  assert(pin && source, `assigned source exists: ${id}`);
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(source)).digest('hex'), pin.sourceHash, `${id} source pin`);
  const baseDice = source.description.match(/(\d+d\d+)(?=\s*\+\s*MOVE)/i)?.[1];
  assert(baseDice, `${id} source damage dice`);
  const dice = [baseDice, ...(source.higher_levels?.match(/\d+d\d+/g) ?? [])];
  assert.equal(dice.length, 4, `${id} has four source tiers`);
  const type = source.type.toLowerCase();
  const range = source.range === 'Melee' ? 5 : Number.parseInt(source.range, 10);

  for (const [index, level] of levels.entries()) {
    const initial = create({
      a: { species: 'exeggcute', level, moves: [{ id, pp: 3 }], scores },
      b: { species: 'squirtle', maxHP: 1000, ac: 10 },
    });
    assert.equal(battleMoveRange(registry, initial.combatants.find(p => p.id === 'a'), id), range, `${id} range`);
    const [count, sides] = dice[index].split('d').map(Number);
    const hit = command(initial, { action: 'attack', actorId: 'a', targetId: 'b', moveId: id }, {
      faces: [20, ...Array(count * 2).fill(sides)],
    });
    const breakdown = hit.result.events.attackBreakdown;
    const stats = getMoveStats(level, scores, registry.getMove(id).movePower, registry.getSpecies('exeggcute').types, type);
    const expected = Math.floor((count * 2 * sides + stats.damageBonus) * typeMultiplier(type, registry.getSpecies('squirtle')));
    assert.equal(breakdown.damage.rolls[0].sides, sides, `${id} level ${level} dice`);
    assert.equal(breakdown.damage.rolls[0].faces.length, count * 2, `${id} level ${level} critical dice`);
    assert.equal(breakdown.hpLost, expected, `${id} level ${level} damage`);
    assert.equal(summary(hit.result.state).pokemon.a.pp[id], 2, `${id} PP`);
    assert.equal(summary(hit.result.state).turn.resources.actionAvailable, false, `${id} action`);
    const status = statusCases[id];
    if (status) {
      const hasStatus = state => summary(state).pokemon.b.volatile.includes(status[0]) || summary(state).pokemon.b.nonvolatile === status[0];
      assert(hasStatus(hit.result.state), `${id} threshold status on natural 20`);
      const [diceCount] = dice[index].split('d').map(Number);
      const below = command(initial, { action: 'attack', actorId: 'a', targetId: 'b', moveId: id }, {
        faces: [status[1] - 1, ...Array(diceCount).fill(1)],
      });
      const at = command(initial, { action: 'attack', actorId: 'a', targetId: 'b', moveId: id }, {
        faces: [status[1], ...Array(diceCount).fill(1)],
      });
      assert.equal(hasStatus(below.result.state), false, `${id} below status threshold`);
      assert.equal(hasStatus(at.result.state), true, `${id} at status threshold`);
    }

    const miss = command(initial, { action: 'attack', actorId: 'a', targetId: 'b', moveId: id }, { faces: [1] });
    assert.equal(miss.result.events.attackBreakdown.accuracy.hit, false, `${id} miss`);
    assert.equal(summary(miss.result.state).pokemon.b.hp, 1000, `${id} miss damage`);
  }
}

console.log(`Basic direct parity: ${ids.length} pinned source moves x four tiers; range, critical dice, damage, PP/action, miss, statuses and V2 replay PASS`);
