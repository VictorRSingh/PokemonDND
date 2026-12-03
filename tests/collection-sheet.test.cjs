const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { PgDialect, QueryBuilder } = require('drizzle-orm/pg-core');
const { getTableName } = require('drizzle-orm');

require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, file);

const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  return resolve.call(this, request.startsWith('@/') ? path.join(__dirname, '../src', request.slice(2)) : request, ...args);
};
const records = [{ id: 'first' }, { id: 'second' }];
const { selectPokemon, collectionState, collectionHp, collectionPath, personalPokemonEdit } = require('../src/lib/collection-sheet.ts');
assert.equal(selectPokemon(records), records[0]);
assert.equal(selectPokemon(records, 'second'), records[1]);
assert.equal(selectPokemon(records, 'another-player-pokemon'), records[0]);
assert.equal(selectPokemon([], 'missing'), undefined);
assert.equal(collectionState(null), 'missing-trainer');
assert.equal(collectionState({ pokemon: [] }), 'empty-team');
assert.equal(collectionState({ pokemon: records }), 'team');
assert.deepEqual(collectionHp({ data: { hit_points: 12, current_hit_points: 0 } }), { max: 12, current: 0 });
assert.deepEqual(collectionHp({ data: { hit_points: 12 } }), { max: 12, current: 12 });
assert.equal(collectionPath('campaign', 'trainer'), '/campaigns/campaign/trainer');
assert.equal(collectionPath('campaign', 'pokemon', 'x/y'), '/campaigns/campaign/pokemon?pokemon=x%2Fy');
assert.deepEqual(personalPokemonEdit('0', ' Scout ', 10), { current_hit_points: 0, given_name: 'Scout' });
for (const hp of [' ', '-1', '11', 'Infinity', 'x']) assert.equal(personalPokemonEdit(hp, 'Scout', 10), null);
const { createGameDataRegistry } = require('../src/engine/data/registry.ts');
const raw = name => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'data', name+'.json'), 'utf8'));
const registry = createGameDataRegistry(raw('pokemon_master_list'), raw('move_list'), raw('nature_list'));
assert.equal(registry.getMove('not-in-the-dataset'), undefined);
assert.equal(registry.getSpecies('not-in-the-dataset'), undefined);
assert.ok(registry.getMove('scratch').description);

const dialect = new PgDialect();
const predicates = [];
const writes = [];
let reads = [];
let session = null;
let policy = 'unrestricted';
let isPlayer = true;
function selectBuilder() {
  return {
    from() { return this; },
    where(sql) { predicates.push(dialect.sqlToQuery(sql)); return this; },
    orderBy() { return this; },
    for() { return this; },
    then(callback) { return Promise.resolve(reads.shift() ?? []).then(callback); },
  };
}
const tx = {
  select: selectBuilder,
  insert(table) { return { values(values) {
    writes.push({ table: getTableName(table), values });
    return { returning: async () => [{ id: 'campaign-trainer', ...values }] };
  } }; },
};
const db = {
  select: fields => new QueryBuilder().select(fields),
  transaction: async action => action(tx),
  update(table) { writes.push({ table: getTableName(table) }); return {
    set() { return this; },
    where(sql) { predicates.push(dialect.sqlToQuery(sql)); return this; },
    returning: async () => [],
  }; },
};
const load = Module._load;
Module._load = function (request, parent, ...args) {
  if (request === '@/db') return { db };
  if (request === './campaign-permissions' && parent.filename.endsWith('campaign-characters.ts')) {
    return { requireCampaignMember: async () => ({
      campaign: { status: 'active', settings: { characterImportPolicy: policy } },
      membership: { id: 'own-campaign-membership', isPlayer },
    }) };
  }
  if (request === './auth' && parent.filename.endsWith('game-api.ts')) return { authOptions: {} };
  if (request === 'next-auth/next') return { getServerSession: async () => session };
  return load.call(this, request, parent, ...args);
};

async function main() {
  const { createCampaignCharacter, getCampaignCharacter } = require('../src/services/campaign-characters.ts');
  const campaign = 'a1000000-0000-4000-8000-000000000000';
  const pokemonId = 'a2000000-0000-4000-8000-000000000000';
  const source = 'a3000000-0000-4000-8000-000000000000';
  const requestImport = () => createCampaignCharacter('requesting-player', campaign, { mode: 'import', sourceCharacterId: source });
  const state = Object.freeze({ given_name: 'Scout', current_hit_points: 4 });
  reads = [[{ id: campaign }], [], [{ id: source, name: 'Personal Trainer' }], [{ name: 'Bulbasaur', number: 1, data: state }]];
  await requestImport();
  assert.deepEqual(writes.map(row => row.table), ['campaign_characters', 'campaign_pokemon']);
  assert.equal(writes[1].values[0].data.current_hit_points, 4);
  assert.equal(state.current_hit_points, 4);
  assert.ok(predicates.some(query => query.params.includes(source) && query.params.includes('requesting-player')));
  writes.length = 0;
  for (const value of ['restricted', 'fresh_start', 'dm_approval']) {
    policy = value;
    reads = [[{ id: campaign }], []];
    await assert.rejects(requestImport(), error => error.status === 403);
  }
  policy = 'unrestricted';
  reads = [[{ id: campaign }], [], []];
  await assert.rejects(requestImport(), error => error.status === 404);
  isPlayer = false;
  reads = [[{ id: campaign }]];
  await assert.rejects(getCampaignCharacter('requesting-player', campaign), error => error.status === 403);
  assert.equal(writes.length, 0);
  const update = require('../src/pages/api/pokemon/[id].ts').default;
  const handler = async () => {
    const response = { setHeader() {}, status(code) { this.code = code; return this; }, json() {}, end() {} };
    await update({ method: 'PATCH', query: { id: pokemonId }, headers: { 'content-type': 'application/json' },
      body: { current_hit_points: 1 } }, response);
    return response.code;
  };
  assert.equal(await handler(), 401);
  assert.equal(writes.length, 0);
  session = { user: { id: 'different-player' } };
  assert.equal(await handler(), 404);
  assert.ok(predicates.some(query => query.params.includes(pokemonId) && query.params.includes('different-player')));
  console.log('Collection selection, metadata, edit validation, authorization and copy isolation passed');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
