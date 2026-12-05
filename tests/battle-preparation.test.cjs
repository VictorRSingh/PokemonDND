const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return resolve.call(this, request.startsWith('@/') ? path.join(__dirname, '../src', request.slice(2)) : request, ...args);
};

const { applyCombat } = require('../src/engine/core/persistent-combat.ts');
const { authorizeMultiplayer, requiredPlayersReady, setReady } = require('../src/engine/core/multiplayer.ts');
const { createEncounter } = require('../src/engine/core/encounter.ts');
const { createRulesetSnapshot } = require('../src/engine/core/rules.ts');
const { createGameDataRegistry } = require('../src/engine/data/registry.ts');
const { deploymentCommand, mapAxis, registeredOwners, startBlocker, startRequirements, isNewerEncounterSnapshot } = require('../src/lib/battle-preparation.ts');
const { savedBattleHref, isEncounterId } = require('../src/lib/campaign-adventure.ts');

const raw = ['pokemon_master_list', 'move_list', 'nature_list'].map(name =>
  JSON.parse(fs.readFileSync(path.join(__dirname, '../public/data', name + '.json'), 'utf8')));
const registry = createGameDataRegistry(...raw);
const species = registry.getSpecies('bulbasaur');
const row = id => ({
  id, trainerId: 'trainer-one', trainerName: 'Fixture Trainer', name: species.name, number: species.number,
  data: { current_level: species.baseLevel, level: species.baseLevel, armor_class: species.armorClass,
    hit_points: species.baseHP, current_hit_points: species.baseHP,
    stats: Object.fromEntries(Object.entries(species.abilityScores).map(([key, value]) => [key, { value }])),
    selected_moves: ['Vine Whip'] },
});
const roster = [row('first'), row('second')];
const encounterId = '12000000-0000-4000-8000-000000000000';
let state = createEncounter(encounterId, 'wild', createRulesetSnapshot('classic', { activePokemonLimit: 1 }), 123);
const activeCmd = deploymentCommand('first', undefined, 'active');
const reserveCmd = deploymentCommand('second', undefined, 'recalled');
const apply = (command, rows = roster) => applyCombat(state, registry, command, rows, 'normal', false).result.state;
assert.throws(() => apply(activeCmd, []), /Roster Pokémon unavailable/);
assert.throws(() => apply(activeCmd, [{ ...roster[0], data: { ...roster[0].data, current_hit_points: 0 } }]), /fainted/);
state = apply(activeCmd);
state = apply(reserveCmd);
assert.equal(state.combatants.find(actor => actor.id === 'first').deployment, 'active');
assert.equal(state.combatants.find(actor => actor.id === 'second').deployment, 'recalled');
assert.equal(deploymentCommand('first', state.combatants.find(actor => actor.id === 'first'), 'active'), undefined);
assert.throws(() => apply(activeCmd), /Duplicate Pokémon/);
assert.throws(() => apply(deploymentCommand('second', state.combatants.find(actor => actor.id === 'second'), 'active')), /limit exceeded/);
assert.equal(mapAxis.length, 15);
assert.equal(mapAxis.at(0), -30);
assert.equal(mapAxis.at(-1), 40);

const player = { memberId: 'one', player: true, manager: false, automated: false };
const gm = { memberId: 'gm', player: false, manager: true, automated: false };
assert.equal(requiredPlayersReady({owners:{first:'one'},ready:{one:true}},new Set(['one'])),false);
assert.equal(requiredPlayersReady({owners:{first:'one'},ready:{one:true}},new Set(['one','other'])),false);
assert.equal(requiredPlayersReady({owners:{first:'one',second:'other'},ready:{one:true}},new Set(['one','other'])),false);
assert.equal(requiredPlayersReady({owners:{first:'one',second:'other'},ready:{one:true,other:true}},new Set(['one','other'])),true);
let lobby = { owners: { 'trainer-trainer-one': 'one', first: 'one', second: 'one' }, ready: {} };
assert.deepEqual(registeredOwners(lobby), ['one']);
assert.throws(() => setReady(state, lobby, gm, true), /Select an active/);
assert.ok(authorizeMultiplayer(state, lobby, { ...player, memberId: 'other' }, activeCmd, 'one'));
assert.equal(startBlocker(state, lobby, gm), 'All registered trainers must be ready');
lobby = setReady(state, lobby, player, true);
assert.equal(startBlocker(state, lobby, gm, new Set(['another'])), 'A registered trainer is no longer eligible for this battle.');
assert.equal(startBlocker(state, lobby, gm), 'Add an opponent before starting.');
assert.match(startBlocker(state, lobby, gm, new Set(['one'])), /At least two active player trainers/);
assert.match(startBlocker(state, lobby, gm, new Set(['one','other'])), /Every active player must register/);
const twoPlayerLobby={owners:{'trainer-one':'one',first:'one','trainer-other':'other','guest-pokemon':'other'},ready:{one:true,other:true}};
assert.equal(startRequirements(state,twoPlayerLobby,gm,new Set(['one','other'])).some(row=>row.id==='trainers'&&row.status!=='ready'),false);
assert.deepEqual(startRequirements(state,lobby,gm).filter(row=>row.status!=='ready').map(row=>[row.id,row.status]),[['opponent','blocked']]);
assert.deepEqual(startRequirements(state,lobby,player).filter(row=>row.status!=='ready').map(row=>[row.id,row.status]),[['opponent','waiting']]);
const onlyReserves={...state,combatants:state.combatants.map(actor=>actor.kind==='pokemon'?{...actor,deployment:'recalled'}:actor)};
assert.equal(startRequirements(onlyReserves,lobby,player).some(row=>row.id==='readiness'),false);
assert.match(startBlocker(state, lobby, player), /permission/i);

const enemy = { action: 'register', side: 1, selection: { kind: 'species', speciesId: 'charmander' } };
assert.ok(authorizeMultiplayer(state, lobby, player, enemy));
assert.throws(() => apply({ ...enemy, selection: { kind: 'species', speciesId: 'missing' } }), /Unknown species/);
state = apply(enemy);
const firstEnemy = state.combatants.find(actor => actor.sideId === 'side-1');
const withoutEnemy = apply({ action: 'remove-setup', actorId: firstEnemy.id });
assert.ok(!withoutEnemy.combatants.some(actor => actor.sideId === 'side-1'));
assert.ok(withoutEnemy.version > state.version);
const foe = state.combatants.find(actor => actor.sideId === 'side-1');
assert.equal(authorizeMultiplayer(state, lobby, gm, { action: 'remove-setup', actorId: foe.id }), undefined);
assert.ok(authorizeMultiplayer(state, lobby, player, { action: 'remove-setup', actorId: foe.id }));
assert.throws(() => apply({ action: 'map', terrain: { '45,0': 'water' } }), /Invalid terrain/);
assert.throws(() => apply({ action: 'map', terrain: { '0,0': 'wall' } }), /occupied placement/);
const terrainCommand = { action: 'map', terrain: { '20,20': 'water' } };
assert.ok(authorizeMultiplayer(state, lobby, player, terrainCommand));
assert.equal(authorizeMultiplayer(state, lobby, gm, terrainCommand), undefined);
state = apply(terrainCommand);
assert.equal(state.battlefieldTerrain['20,20'], 'water');
assert.throws(() => apply({ action: 'place', actorId: 'first', position: foe.position }), /occupied placement/);
state = apply({ action: 'place', actorId: 'first', position: { x: 15, y: 15, elevation: 0 } });
assert.equal(state.combatants.find(actor => actor.id === 'first').position.x, 15);
const trainer = state.combatants.find(actor => actor.kind === 'trainer');
const moveTrainer = { action: 'place', actorId: trainer.id, position: { x: 40, y: -30, elevation: 0 } };
assert.ok(authorizeMultiplayer(state, lobby, player, moveTrainer));
assert.equal(authorizeMultiplayer(state, lobby, gm, moveTrainer), undefined);
const beforeInvalid = structuredClone(state);
assert.throws(() => apply({ ...moveTrainer, position: { ...moveTrainer.position, x: 39 } }), /Invalid or occupied placement/);
assert.deepEqual(state, beforeInvalid);
state = apply(moveTrainer);
assert.deepEqual(state.combatants.find(actor => actor.id === trainer.id).position, moveTrainer.position);
const painted = apply({ action: 'map', terrain: { ...state.battlefieldTerrain, '40,-30': 'difficult', '35,-30': 'wall' } });
assert.equal(painted.battlefieldTerrain['40,-30'], 'difficult');
assert.equal(painted.version, state.version + 1);
assert.throws(() => applyCombat(painted, registry, {
  ...moveTrainer, position: { ...moveTrainer.position, x: 35 },
}, roster, 'normal', false), /Invalid or occupied placement/);
assert.equal(state.battlefieldTerrain['35,-30'], undefined);
assert.equal(startBlocker(state, twoPlayerLobby, gm, new Set(['one','other'])), undefined);
const started = apply({ action: 'start' });
assert.equal(started.status, 'active');
assert.equal(started.id, encounterId);
assert.ok(started.initiative.length >= 2);
assert.equal(started.battlefieldTerrain['20,20'], 'water');
assert.match(savedBattleHref('campaign', started.id), /battle\?encounter=12000000/);
assert.equal(isEncounterId('sandbox'), false);
assert.ok(started.version > state.version);
const response = { id: encounterId, version: started.version, state: started };
assert.equal(isNewerEncounterSnapshot(response, encounterId, state.version), true);
assert.equal(isNewerEncounterSnapshot(response, encounterId, started.version), false);
assert.equal(isNewerEncounterSnapshot(response, encounterId, started.version + 1), false);
assert.equal(isNewerEncounterSnapshot(response, 'another-encounter', state.version), false);
assert.equal(isNewerEncounterSnapshot({ ...response, state }, encounterId, state.version), false);
console.log('Battle preparation deployment, launch, ownership, terrain, placement and stable encounter routing passed');

async function checkPreparationTransaction() {
  const { getTableName } = require('drizzle-orm');
  const published = [];
  const updates = [];
  let stored = { id: encounterId, state, version: state.version, status: 'setup', createdBy: 'gm',
    lobby: { ...lobby, ready: { one: true, other: true } } };
  let canUpdate = true;
  class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }
  const tx = {
    select() { return {
      from(table) { this.table = getTableName(table); return this; },
      where() { return this; },
      for() { return this; },
      then(resolve) { return Promise.resolve(this.table === 'campaign_encounters' ? [stored] : []).then(resolve); },
    }; },
    update(table) { return { set(values) {
      assert.equal(getTableName(table), 'campaign_encounters');
      return { where: () => ({ returning: async () => {
        if (!canUpdate) return [];
        stored = { ...stored, ...values };
        updates.push(stored);
        return [stored];
      } }) };
    } }; },
    insert(table) { return { values: async event => {
      assert.equal(getTableName(table), 'campaign_encounter_events');
      published.push(event);
    } }; },
  };
  const load = Module._load;
  Module._load = function (request, parent, ...args) {
    if (request === '@/db') return { db: { transaction: action => action(tx) } };
    if (request === '@/lib/game-api') return { ApiError };
    if (request === './persistent-history') return { recordCompletion: async () => {} };
    if (request === './campaign-permissions') return {
      requireCampaignMember: async user => ({
        campaign: { status: 'active', dmMode: 'human', playMode: 'multiplayer', settings: { difficulty: 'normal' } },
        membership: { id: user === 'player' ? 'one' : user },
      }),
      campaignPermissions: access => ({ owner: access.membership.id === 'gm', dm: false, player: access.membership.id === 'one' }),
    };
    return load.call(this, request, parent, ...args);
  };
  try {
    const { executePersistentCombat } = require('../src/services/persistent-combat.ts');
    const execute = (user, expectedVersion, command) => executePersistentCombat(user, 'campaign', encounterId, expectedVersion, command);
    const firstVersion = stored.version;
    const swap = { action: 'deploy-setup', actorId: 'first', reserve: true };
    await assert.rejects(execute('player', firstVersion - 1, swap), error => error.status === 409);
    await assert.rejects(execute('another', firstVersion, swap), error => error.status === 403);
    await assert.rejects(execute('player', firstVersion, terrainCommand), error => error.status === 403);
    assert.equal(updates.length, 0);
    assert.equal(published.length, 0);
    const result = await execute('player', firstVersion, swap);
    assert.equal(result.lobby.ready.one, false);
    assert.equal(result.lobby.ready.other, true);
    assert.equal(result.lobby.owners.first, 'one');
    assert.equal(result.state.combatants.find(actor => actor.id === 'first').deployment, 'recalled');
    assert.equal(published[0].kind, 'deploy-setup');
    await assert.rejects(execute('player', firstVersion, swap), error => error.status === 409);
    await assert.rejects(execute('player', stored.version, { action: 'ready', ready: true }), error => error.status === 409);
    canUpdate = false;
    await assert.rejects(execute('gm', stored.version, { action: 'map', terrain: {} }), error => error.status === 409);
    assert.equal(updates.length, 1);
    assert.equal(published.length, 1);
  } finally {
    Module._load = load;
  }
}
checkPreparationTransaction().then(() => console.log('Persistent version conflicts and affected-trainer readiness reset passed'))
  .catch(error => { console.error(error); process.exitCode = 1; });
