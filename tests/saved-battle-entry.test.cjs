const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const filename = path.join(root, 'src/pages/campaigns/[id]/battle.tsx');
const inputs = { authenticated: true, member: true, player: true, status: 'active' };
let localStarts = 0;
const campaignId = 'f1000000-0000-4000-8000-000000000001';
const encounterId = 'f2000000-0000-4000-8000-000000000002';
const page = new Module(filename, module);
page.filename = filename;
page.paths = module.paths;
page.require = request => {
  if (request === '@/lib/require-session') return {
    requireSession: async () => inputs.authenticated
      ? { props: { session: { user: { id: 'user' } } } }
      : { redirect: { destination: '/', permanent: false } },
  };
  if (request === '@/services/campaign-permissions') return {
    requireCampaignMember: async () => {
      if (!inputs.member) throw Error('Not a member');
      return { campaign: { id: campaignId, status: inputs.status, playMode: 'solo', settings: {} }, membership: { id: 'member' } };
    },
    campaignPermissions: () => ({ owner: false, dm: false, player: inputs.player }),
  };
  if (request === '@/services/campaign-characters') return { listBattleRoster: async () => [] };
  if (request === '@/engine/core/campaign-rules') return {
    createCampaignEncounter(campaign) {
      localStarts++;
      if (campaign.status !== 'active') throw Error('Campaign must be active');
      return { campaignId, id: 'sandbox-state' };
    },
  };
  if (request === '@/lib/campaign-adventure') {
    const source = fs.readFileSync(path.join(root, 'src/lib/campaign-adventure.ts'), 'utf8');
    const helper = new Module(request, module);
    helper._compile(transpile(source, 'campaign-adventure.ts'), 'campaign-adventure.ts');
    return helper.exports;
  }
  if (request === 'crypto') return require('node:crypto');
  return {};
};

function transpile(source, fileName) {
  return ts.transpileModule(source, { fileName, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
}

page._compile(transpile(fs.readFileSync(filename, 'utf8'), filename), filename);
const open = encounter => page.exports.getServerSideProps({ params: { id: campaignId }, query: { encounter } });

(async () => {
  for (const status of ['paused', 'completed', 'active']) {
    inputs.status = status;
    const { props } = await open(encounterId);
    assert.equal(props.encounterTarget, encounterId, 'Saved SSR entry must survive campaign status '+status);
    assert.equal(props.campaignActive, status === 'active');
    assert.equal(props.initial, undefined);
  }
  const recovery = await open(undefined);
  assert.equal(recovery.props.entry, 'recovery');
  assert.equal(localStarts, 0, 'Saved and bare routes never initialize a sandbox');
  const sandbox = await open('sandbox');
  assert.equal(sandbox.props.initial.id, 'sandbox-state');
  assert.equal(localStarts, 1);
  assert.equal((await open('not-an-id')).props.unavailableCampaignId, campaignId);
  assert.equal((await open([encounterId])).props.unavailableCampaignId, campaignId);
  assert.match((await open('new')).redirect.destination, /\/encounters$/);
  inputs.player = false;
  assert.equal((await open(encounterId)).props.unavailableCampaignId, campaignId);
  inputs.member = false;
  assert.equal((await open(encounterId)).props.unavailableCampaignId, campaignId);
  inputs.authenticated = false;
  assert.equal((await open(encounterId)).redirect.destination, '/');
  console.log('Saved battle SSR entry, inactive reads, explicit sandbox, recovery and access guards passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
