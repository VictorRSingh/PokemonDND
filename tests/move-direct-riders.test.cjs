const assert = require('node:assert/strict');
const {create, command} = require('../scripts/move-sandbox.cjs');

const tiers = [1,5,10,17];
const get = (state, id = 'b') => state.combatants.find(p => p.id === id);
const has = (p, kind) => p.nonvolatile?.kind === kind || p.volatile.some(s => s.kind === kind) ||
 p.modifiers?.some(m => m.kind === kind) || false;
const ready = (id, level, spec = {}) => create({
 a:{level, species:'charmander', moves:[{id, pp:2}]}, b:{ac:8, maxHP:500, ...spec.b}, ...spec.extra
});
const attack = (state, moveId, faces, actorId = 'a', targetId = 'b') =>
 command(state, {action:'attack', actorId, targetId, moveId}, {faces}).result;
const end = (state, actorId) => command(state, {action:'end-turn', actorId}, {policy:'max'}).result.state;

function damage(result, count, sides, id) {
 const breakdown = result.events.attackBreakdown;
 assert.equal(breakdown.damage.rolls[0].faces.length, count, id);
 assert.equal(breakdown.damage.rolls[0].sides, sides, id);
 assert.equal(get(result.state,'a').pokemon.learnedMoves[0].pp.remaining, 1, id);
 assert.equal(result.state.turn.resources.actionAvailable, false, id);
 return breakdown;
}

const common = ['1d10','2d8','5d4','4d8'];
const heavy = ['1d12','2d8','2d12','6d6'];
const standard = ['2d6','2d8','4d6','6d6'];
const strong = ['2d8','2d10','3d10','4d12'];
const burst = ['4d4','2d12','4d8','8d6'];
const charge = ['2d10','3d8','4d10','7d8'];
const riders = [
 ['air-slash',heavy,15,'flinched'],
 ['blaze-kick',standard,18,'burned',undefined,19],
 ['bone-club',common,18,'flinched'],
 ['chatter',common,0,'confused'],
 ['dizzy-punch',heavy,18,'confused'],
 ['dragon-rush',burst,17,'flinched'],
 ['dynamic-punch',burst,0,'confused'],
 ['extrasensory',standard,19,'flinched'],
 ['fire-fang',common,19,'burned','flinched'],
 ['fire-punch',heavy,19,'burned'],
 ['force-palm',common,16,'paralyzed'],
 ['grass-knot',common,19,'prone'],
 ['gunk-shot',['1d10','3d8','4d10','7d8'],16,'poisoned'],
 ['headbutt',heavy,18,'prone'],
 ['hurricane',['3d6','3d8','6d6','7d8'],15,'confused'],
 ['hyper-fang',standard,18,'flinched',undefined,19],
 ['ice-fang',common,19,'frozen','flinched'],
 ['ice-punch',heavy,19,'frozen'],
 ['icicle-crash',standard,15,'flinched'],
 ['icy-wind',['1d8','2d6','4d4','3d10'],18,'prone'],
 ['inferno',burst,0,'burned'],
 ['needle-arm',common,15,'flinched'],
 ['poison-tail',['1d8','2d6','4d4','3d10'],19,'poisoned',undefined,19],
 ['psychic',strong,18,'confused'],
 ['rock-climb',strong,17,'confused'],
 ['rolling-kick',common,18,'flinched'],
 ['sacred-fire',['5d6','4d10','6d10','8d12'],10,'burned'],
 ['scald',standard,16,'burned'],
 ['sludge-wave',strong,19,'poisoned'],
 ['steamroller',common,15,'flinched'],
 ['stomp',common,18,'flinched'],
 ['thunder-fang',common,19,'paralyzed','flinched'],
 ['thunder-punch',heavy,19,'paralyzed'],
 ['twister',['1d6','1d12','2d8','4d6'],16,'flinched'],
 ['zap-cannon',charge,15,'paralyzed'],
 ['zen-headbutt',standard,17,'flinched']
];

for (const [id, expressions, baseThreshold, kind, secondary, crit = 20] of riders) {
 for (const [i, level] of tiers.entries()) {
  const threshold = id === 'dizzy-punch' && level === 17 ? 17 : baseThreshold;
  const [count, sides] = expressions[i].split('d').map(Number);
  const state = ready(id, level);
  for (const face of threshold ? [threshold - 1, threshold, 20] : [8, 20]) {
   const critical = face >= crit;
   const dice = count * (critical ? 2 : 1);
   const result = attack(state, id, [face, ...Array(dice).fill(2)]);
   assert.equal(damage(result, dice, sides, id).accuracy.critical, critical, id);
   assert.equal(has(get(result.state), kind), face >= threshold, id);
   if (secondary) assert.equal(has(get(result.state), secondary), face >= threshold, id);
  }
  const miss = attack(state, id, [1]);
  assert.equal(miss.events.attackBreakdown.damage, undefined, id);
  assert.equal(has(get(miss.state), kind), false, id);
 }
}

const lateSlash = ready('air-slash', 1, {extra:{initiative:[1,20]}});
const late = attack(end(lateSlash, 'b'), 'air-slash', [15,2]);
assert.equal(has(get(late.state), 'flinched'), false);

const largeKnot = ready('grass-knot', 1, {b:{species:'onix'}});
damage(attack(largeKnot, 'grass-knot', [19,2,2]), 2, 10, 'grass-knot');

for (const [id, expressions, ability, kind, saveOnly] of [
 ['aurora-beam',common,'con','frozen'], ['body-slam',standard,'str','prone'],
 ['low-sweep',common,'str','prone'], ['mirror-shot',common,'con','next-attack-disadvantage'],
 ['nuzzle',['1d4','2d4','1d12','4d4'],'con','paralyzed'], ['sludge',common,'con','poisoned'],
 ['psybeam',common,'wis','confused',true], ['rock-slide',heavy,'dex','prone',true]
]) {
 for (const [i, level] of tiers.entries()) {
  const [count, sides] = expressions[i].split('d').map(Number);
  const state = ready(id, level);
  for (const [face, success] of [[1,false],[20,true]]) {
   const dice = Array(count).fill(2);
   const result = attack(state, id, saveOnly ? [face, ...dice] : [18, ...dice, face]);
   if (!saveOnly) damage(result, count, sides, id);
   else assert.equal(result.events.attackBreakdown, undefined, id);
   assert.equal(has(get(result.state), kind), !success, id);
   assert.match(result.message, new RegExp(ability.toUpperCase() + ' save .*: ' + (success ? 'success' : 'failed')), id);
   const typeFactor = {'aurora-beam':0.5, 'mirror-shot':0.5, nuzzle:2}[id] ?? 1;
   assert.equal(get(result.state).currentHP, 500 - (saveOnly && success ? count : count * 2) * typeFactor, id);
   assert.equal(get(result.state,'a').pokemon.learnedMoves[0].pp.remaining, 1, id);
  }
  if (!saveOnly) assert.doesNotMatch(attack(state, id, [1]).message, / saving throw| save /, id);
 }
}
console.log('Direct riders PASS (36 natural-roll and 8 save riders at four tiers, including critical and secondary effects)');
