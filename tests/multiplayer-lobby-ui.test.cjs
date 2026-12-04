const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};

const { multiplayerLaunchState } = require('../src/lib/multiplayer-lobby-ui.ts');
const root = path.resolve(__dirname, '..');

async function main() {
  const hostOnly = multiplayerLaunchState([{ player: true, ready: true }], true);
  assert.equal(hostOnly.canStart, false, 'one ready host cannot start multiplayer');
  assert.equal(hostOnly.message, 'Invite at least one more player to begin.');

  const hostAndDm = multiplayerLaunchState([
    { player: true, ready: true },
    { player: false, ready: false },
  ], true);
  assert.equal(hostAndDm.playerCount, 1, 'a non-playing DM is not counted as a player');
  assert.equal(hostAndDm.canStart, false);

  const waiting = multiplayerLaunchState([
    { player: true, ready: true },
    { player: true, ready: false },
  ], true);
  assert.equal(waiting.readyCount, 1);
  assert.equal(waiting.canStart, false, 'every player must ready');

  const confirmed = multiplayerLaunchState([
    { player: true, ready: true },
    { player: true, ready: true },
  ], true);
  assert.equal(confirmed.canStart, true);
  assert.equal(multiplayerLaunchState([
    { player: true, ready: true },
    { player: true, ready: true },
  ], false).canStart, false, 'the UI also respects the server start gate');

  const buildLobbyBrowser = require('./lobby-browser-bundle.cjs');
  const bundle = await buildLobbyBrowser(root);
  const js = bundle.script.toString();
  for (const text of ['Create Multiplayer Lobby', 'HOST ROOM SETUP', 'INVITE', 'READY', 'Invite players']) {
    assert.equal(js.includes(text), true, `compiled UI contains ${text}`);
  }
  assert.equal(bundle.html.includes('"invite" "team"'), true, 'narrow layout places invites before player cards');
  console.log('Multiplayer lobby UI/state: three-step flow, prominent invite placement and two-player/all-ready launch gate PASS.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
