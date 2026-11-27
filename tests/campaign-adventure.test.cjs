const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);

const { isEncounterId, isSavedEncounter, nextAdventure, savedBattleHref } = require('../src/lib/campaign-adventure.ts');
const ids = ['c6c20000-0000-4000-8000-000000000001', 'c6c20000-0000-4000-8000-000000000002'];
const encounter = (status, index = 0) => ({ id: ids[index], status, createdAt: '2026-11-26T18:00:00Z' });
const player = { canEnter: true, campaignActive: true, isPlayer: true, canCreate: false, roster: 'ready', encounters: [] };
const gm = { ...player, isPlayer: false, canCreate: true, roster: 'missing' };
const check = (initial, changes, kind) => assert.equal(nextAdventure({ ...initial, ...changes }).kind, kind);

check(player, { roster: 'missing' }, 'trainer');
check(player, { roster: 'empty' }, 'team');
check(player, { roster: 'loading' }, 'loading');
check(player, { roster: 'error' }, 'error');
check(gm, {}, 'prepare');
check(gm, { isPlayer: true }, 'trainer');
check(gm, { isPlayer: true, roster: 'empty' }, 'team');
check(gm, { isPlayer: true, roster: 'ready' }, 'prepare'); // Playing owner in automated mode.
check(player, {}, 'waiting');
check(player, { encounters: 'error' }, 'error');
check(player, { encounters: 'loading' }, 'loading');
check(player, { canEnter: false, encounters: [encounter('active')] }, 'unavailable');
check(gm, { campaignActive: false }, 'inactive');
check(player, { encounters: [encounter('setup')] }, 'battle');
check(player, { encounters: [encounter('active')] }, 'battle');
check(player, { encounters: [encounter('paused')] }, 'battle');
check(gm, { encounters: [encounter('paused')] }, 'battle');
check(player, { encounters: [encounter('completed')] }, 'journal');
check(gm, { encounters: [encounter('completed')] }, 'prepare');
check(player, { encounters: [{ status: 'active' }] }, 'error');
check(player, { encounters: [null, encounter('unknown')] }, 'error');
assert.deepEqual(nextAdventure({ ...player, encounters: [encounter('completed'), encounter('setup', 1)] }), {
  kind: 'battle', encounter: encounter('setup', 1),
});
const available = [encounter('active'), encounter('setup', 1)];
assert.deepEqual(nextAdventure({ ...gm, encounters: available }), { kind: 'choose', encounters: available });
assert.equal(isEncounterId(ids[0]), true);
assert.equal(isEncounterId('new'), false);
assert.equal(isEncounterId(['sandbox', ids[0]]), false);
assert.equal(isSavedEncounter({ ...encounter('active'), createdAt: 'not a date' }), false);
assert.equal(savedBattleHref('campaign', ids[1]), '/campaigns/campaign/battle?encounter=' + ids[1]);
console.log('Campaign headquarters decision and explicit navigation checks passed');
