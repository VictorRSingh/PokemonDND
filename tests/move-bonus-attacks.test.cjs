const assert = require('node:assert/strict');
const {create, command, registry, summary} = require('../scripts/move-sandbox.cjs');

const {decideEnemy} = require('../src/engine/core/combat-ai.ts');
const {PendingDice} = require('../src/engine/core/random.ts');
const moves = {
  accelerock: {range: 15, distance: 10},
  'aqua-jet': {range: 10, distance: 5},
  'bullet-punch': {range: 10, distance: 5},
  'extreme-speed': {range: 15, distance: 10, dice: [[1, 6], [1, 10], [2, 8], [4, 6]]},
  'ice-shard': {range: 50},
  'mach-punch': {range: 10, distance: 5},
  'shadow-sneak': {range: 15},
  'vacuum-wave': {range: 25},
};
const position = (x) => ({x, y: 0, elevation: 0});
const attack = (s, moveId, faces) => command(s, {action: 'attack', actorId: 'a', targetId: 'b', moveId}, {faces});
const scores = {str: 18, dex: 18, con: 18, int: 18, wis: 18, cha: 18};
for (const [id, rule] of Object.entries(moves)) {
  for (const [tier, level] of [1, 5, 10, 17].entries()) {
    const [count, sides] = (rule.dice ?? [[1, 4], [1, 6], [1, 10], [1, 12]])[tier];
    const start = rule.range === 50 ? -25 : 0;
    const x = start + rule.range;
    const state = create({a: {species: 'ditto', position: position(start), level, scores, moves: [{id, pp: 3}]}, b: {species: 'ditto', position: position(x)}});
    const before = summary(state);
    const result = attack(state, id, [18, ...Array(count).fill(sides)]).result;
    const after = summary(result.state);
    const evidence = result.events.attackBreakdown;
    assert.equal(evidence.damage.subtotal, count * sides + (id === 'extreme-speed' ? evidence.damage.rolls[0].modifier : 0), id);
    if (id === 'extreme-speed') assert.equal(evidence.damage.rolls[0].modifier, [0, 1, 2, 4][tier]);
    assert.equal(evidence.quickMovement, rule.distance);
    assert.equal(after.pokemon.a.position.x, start + (rule.distance ?? 0));
    assert.equal(after.pokemon.a.pp[id], 2);
    assert.equal(after.turn.resources.actionAvailable, true);
    assert.equal(after.turn.resources.bonusActionAvailable, false);
    assert.equal(after.turn.movement.a, before.turn.movement.a);
    assert.equal(after.pokemon.b.hp, before.pokemon.b.hp - evidence.damage.final);
    const missed = attack(state, id, [1]).result;
    assert.equal(summary(missed.state).pokemon.b.hp, before.pokemon.b.hp);
    assert.equal(summary(missed.state).pokemon.a.position.x, start + (rule.distance ?? 0));
  }
  {
    const start = rule.range === 50 ? -30 : 0;
    const state = create({a: {moves: [id], position: position(start)}, b: {position: position(start + rule.range + 5)}});
    assert.throws(() => attack(state, id, [18]), /No legal .* route|Target out of range/);
  }
}
const blocked = create({
  a: {moves: ['accelerock']}, b: {position: position(15)},
  terrain: {'5,-5': 'wall', '5,0': 'wall', '5,5': 'wall'},
});
assert.throws(() => attack(blocked, 'accelerock', [18]), /No legal Accelerock route/);
const valid = create({a:{moves:['accelerock']}, b:{position:position(15)}});
assert.throws(() => attack(valid, 'accelerock', [18]), PendingDice);
assert.equal(summary(valid).pokemon.a.position.x, 0);
const bounds = {minX:-30, maxX:40, minY:-30, maxY:40};
assert.equal(decideEnemy(valid, registry, 'a', {}, bounds, 'normal').moveId, 'accelerock');
assert.notEqual(decideEnemy(blocked, registry, 'a', blocked.battlefieldTerrain, bounds, 'normal').moveId, 'accelerock');
console.log('Eight bonus-action attacks: four tiers, MOVE/STAB, route constraints, miss, PP and resource use PASS');
