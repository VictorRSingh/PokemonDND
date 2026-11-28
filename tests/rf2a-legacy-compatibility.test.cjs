const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return resolve.call(this, request.startsWith('@/') ? path.join(root, 'src', request.slice(2)) : request, ...args);
};
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  fileName: file,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);

const { createCampaignEncounter } = require('../src/engine/core/campaign-rules.ts');
const { createRulesetSnapshot } = require('../src/engine/core/rules.ts');
const { applyCombat } = require('../src/engine/core/persistent-combat.ts');
const { PendingDice } = require('../src/engine/core/random.ts');
const { resolveManualDamage, faintedReplacementOptions } = require('../src/engine/core/battle-completion.ts');
const { advanceBattleTurn } = require('../src/engine/core/battle.ts');
const { transitionEncounter, publicEncounter } = require('../src/engine/core/persistent-lifecycle.ts');
const { authoritativeSummary } = require('../src/engine/core/persistent-history.ts');
const { combatContributions, archivedParty } = require('../src/lib/battle-results.ts');
const { checkedSnapshot } = require('../src/lib/saved-battle.ts');
const { createGameDataRegistry } = require('../src/engine/data/registry.ts');

const readData = name => JSON.parse(fs.readFileSync(path.join(root, 'public', 'data', name + '.json'), 'utf8'));
const registry = createGameDataRegistry(...['pokemon_master_list', 'move_list', 'nature_list'].map(readData));
const campaignId = '12000000-0000-4000-8000-000000000101';
const id = '12000000-0000-4000-8000-000000000102';
const firstId = '12000000-0000-4000-8000-000000000103';
const reserveId = '12000000-0000-4000-8000-000000000104';
const trainerId = 'trainer-legacy-trainer';
const dex = Object.fromEntries(['str', 'dex', 'con', 'int', 'wis', 'cha'].map(key => [key, { value: 10 }]));
const roster = [firstId, reserveId].map(pokemonId => ({
  id: pokemonId, trainerId: 'legacy-trainer', trainerName: 'Legacy Trainer', name: 'Charmander', number: 4,
  data: { level: 1, current_level: null, armor_class: 13, hit_points: 20, current_hit_points: null, stats: dex, selected_moves: ['Scratch'] },
}));
const rules = createRulesetSnapshot('classic', { rollMode: 'manual' });
const campaign = { id: campaignId, status: 'active', settings: { defaultActivePokemonLimit: 1, battleRules: rules } };
const apply = (state, command, faces = []) => applyCombat(state, registry, command, roster, 'normal', false, faces);
const publicRow = (state, lobby, archivedAt = null) => ({
  id, campaignId, version: state.version, status: state.status, state: publicEncounter(state), lobby, archivedAt,
});

let setup = createCampaignEncounter(campaign, id, 'wild', 42);
for (const [pokemonId, reserve] of [[firstId, false], [reserveId, true]]) {
  setup = apply(setup, { action: 'register', side: 0, selection: { kind: 'roster', pokemonId }, reserve }).result.state;
}
setup = apply(setup, { action: 'register', side: 1, selection: { kind: 'species', speciesId: 'bulbasaur' } }).result.state;
const legacyLobby = { owners: { [firstId]: 'member', [reserveId]: 'member', [trainerId]: 'member' }, ready: { member: true } };
const archivedAt = '2026-11-28T16:00:00.000Z';
const setupRow = checkedSnapshot(JSON.parse(JSON.stringify(publicRow(setup, legacyLobby, archivedAt))), campaignId, id);
assert.equal(setupRow.archivedAt, archivedAt);
assert.deepEqual(setupRow.lobby, legacyLobby);
assert.equal(Object.hasOwn(setupRow.state, 'modelVersion'), false);
assert.equal(Object.hasOwn(setupRow.state, 'rngState'), false);

const setupBytes = JSON.stringify(setup);
assert.throws(() => apply(setup, { action: 'start' }, [1]), PendingDice);
assert.equal(JSON.stringify(setup), setupBytes);
const started = apply(setup, { action: 'start' }, [1, 20]);
assert.deepEqual(apply(JSON.parse(setupBytes), { action: 'start' }, [1, 20]), started);
const active = started.result.state;
const trainerSlot = active.initiative.find(slot => slot.id === trainerId);
assert.deepEqual(trainerSlot.combatantIds, [trainerId, firstId]);
assert.equal(active.turn.round, 1);
const currentEnemy = active.initiative[active.turn.slotIndex].combatantIds[0];
assert.equal(currentEnemy, 'generated-1-0');

const paused = transitionEncounter(active, 'pause', active.version);
const pausedBytes = JSON.stringify(paused);
const resumed = transitionEncounter(JSON.parse(pausedBytes), 'resume', paused.version);
assert.deepEqual(resumed, { ...active, version: paused.version + 1 });
assert.equal(checkedSnapshot(publicRow(paused, null), campaignId, id).state.status, 'paused');

const fainted = resolveManualDamage(resumed, resumed.version, firstId, 20, 'Legacy replacement fixture', 'operator').state;
assert.deepEqual(faintedReplacementOptions(fainted, firstId), [reserveId]);
assert.throws(() => advanceBattleTurn(fainted, fainted.version, currentEnemy, {}, registry), /fainted Pokémon replacement/);
const replaced = apply(fainted, { action: 'switch', actorId: firstId, incomingId: reserveId }).result.state;
assert.deepEqual(replaced.initiative.find(slot => slot.id === trainerId), { ...trainerSlot, combatantIds: [trainerId, reserveId] });
assert.deepEqual(replaced.turn.resources, fainted.turn.resources);
assert.equal(replaced.rngState, fainted.rngState);
const next = apply(replaced, { action: 'end-turn', actorId: currentEnemy }).result.state;
assert.equal(next.turn.round, 1, 'v1 replacement can enter the inherited slot in the same round');
assert(next.initiative[next.turn.slotIndex].combatantIds.includes(reserveId));

const completed = transitionEncounter(next, 'terminate', next.version);
const events = [{ kind: 'trainer', version: completed.version - 1, details: { message: 'Legacy trainer action', command: { actorId: trainerId } } }];
const archive = JSON.parse(JSON.stringify({ ...publicRow(completed, legacyLobby, archivedAt), events }));
const validated = checkedSnapshot(archive, campaignId, id);
const summary = authoritativeSummary(completed, next.turn.round, events);
assert(archivedParty(summary).some(actor => actor.id === trainerId));
assert.equal(combatContributions(validated.events, new Set(validated.state.combatants.map(actor => actor.id))).get(trainerId), 1);
assert.equal(validated.state.result.kind, 'terminated');
console.log('Legacy setup/active/paused/completed round-trips, RNG replay, archive reads, trainer attribution and inherited same-round replacement passed.');
