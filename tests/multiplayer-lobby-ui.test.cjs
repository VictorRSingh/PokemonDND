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

const { multiplayerLaunchState, ensureBellwaterDestination } = require('../src/lib/multiplayer-lobby-ui.ts');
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
    { player: true, ready: false, host: true, hasParty: true },
    { player: true, ready: true },
  ], true);
  assert.equal(confirmed.canStart, true);
  assert.equal(confirmed.readyCount, 2, 'a valid playing host party makes Start count as readiness');
  assert.equal(multiplayerLaunchState([
    { player: true, ready: false, host: true, hasParty: false },
    { player: true, ready: true },
  ], true).canStart, false, 'a playing host needs a valid party');
  assert.equal(multiplayerLaunchState([
    { player: true, ready: true },
    { player: true, ready: true },
  ], false).canStart, false, 'the UI also respects the server start gate');

  // Simulate a publish that commits, followed by a configure failure.
  // The retry must reuse the same room and definition rather than duplicate either.
  const id='room',api='/api/campaigns/'+id;
  let revision=0,definitions=[],configured=null,publishCount=0,failConfigure=true,uuid=0;
  const req=async (route,method='GET',body)=>{
    if(method==='GET'&&route===api+'/lobby')return {campaignId:id,revision,open:true,manager:true,definitionId:configured,configurationCurrent:!!configured};
    if(method==='GET'&&route===api+'/adventure')return {next:{campaignId:id,revision},definitions};
    assert.equal(body.expectedRevision,revision);
    if(route===api+'/adventure/definitions'){publishCount++;definitions=[{id:'world',title:'Bellwater: Marsh Expedition'}];return {definitionId:'world',revision:++revision};}
    if(route===api+'/lobby'){if(failConfigure)throw Error('configure failed');assert.equal(body.command.definitionId,'world');configured='world';return {revision:++revision};}
    throw Error('Unexpected request');
  };
  await assert.rejects(()=>ensureBellwaterDestination(api,id,req,()=>String(++uuid)),/configure failed/);
  assert.equal(configured,null);
  failConfigure=false;
  assert.equal(await ensureBellwaterDestination(api,id,req,()=>String(++uuid)),'world');
  assert.equal(publishCount,1);
  const savedRevision=revision;
  assert.equal(await ensureBellwaterDestination(api,id,req,()=>String(++uuid)),'world');
  assert.equal(revision,savedRevision,'confirmed rooms are not configured again');
  assert.equal(publishCount,1);
  console.log('Room setup: failed configuration retries existing destination, confirmed room remains unchanged PASS');

  const buildLobbyBrowser = require('./lobby-browser-bundle.cjs');
  const bundle = await buildLobbyBrowser(root);
  const js = bundle.script.toString();
  for (const text of ['Create Multiplayer Lobby', 'HOST ROOM SETUP', 'INVITE', 'READY', 'Invite players']) {
    assert.equal(js.includes(text), true, `compiled UI contains ${text}`);
  }
  assert.equal(bundle.html.includes('"invite" "team"'), true, 'narrow layout places invites before player cards');
  console.log('Multiplayer lobby UI/state: three-step flow, retry-safe destination, host party readiness, guest readiness and two-player gate PASS.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
