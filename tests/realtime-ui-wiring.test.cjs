const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

const hook = read('src/hooks/useRealtime.ts');
assert.match(hook, /notice\.campaignId === callbacks\.current\.campaignId/, 'revision events must match the subscribed campaign');
assert.match(hook, /snapshot\.runId/);
assert.match(hook, /snapshot\.visitId/);
assert.match(hook, /callbacks\.current\.worldScope !== scope/, 'snapshots from prior visits must be ignored');
assert.match(hook, /snapshot\.revision < acceptedRevision/, 'older same-visit snapshots must be ignored');
assert.match(hook, /latest\.revision > result\.data\.revision/, 'late move acknowledgements must not roll back a newer snapshot');
assert.match(hook, /fallbackLimit \?\? 6/, 'outage fallback must stop after a bounded number of reads');
assert.match(hook, /Realtime acknowledgement timed out\. Resynchronize before retrying this command/, 'uncertain movements must not replay');
assert.match(read('src/server/realtime-core.ts'), /\$\{sourceKey \?\? 'campaign'\}/, 'independent encounter versions must deduplicate independently');

const lobby = read('src/pages/campaigns/[id]/lobby.tsx');
assert.match(lobby, /useRealtime\(\{campaignId:id,enabled:data\?\.entry\.campaign\.playMode==='multiplayer',world:false/);
assert.doesNotMatch(lobby, /setInterval\(/, 'multiplayer lobby must not poll while realtime is healthy');
const adventure = read('src/components/campaign/AdventureScreen.tsx');
assert.match(adventure, /useRealtime\(\{campaignId:id,enabled:view\?\.campaign\.playMode==='multiplayer',world:false/);
assert.match(adventure, /view\?\.campaign\.playMode==='multiplayer'\?undefined:setInterval/);
const bellwater = read('src/components/campaign/BellwaterLiveSession.tsx');
assert.match(bellwater, /onWorldSnapshot:snapshot=>\{const current=viewRef\.current/);
assert.match(bellwater, /current\.world\.runId!==snapshot\.runId\|\|current\.world\.visitId!==snapshot\.visitId/);
assert.match(bellwater, /realtime\.move\(intent\)/, 'connected movement must use intent transport');
assert.doesNotMatch(bellwater, /PRESENCE_POLL_MS|setInterval\(\(\)=>void poll\(\)/, 'healthy multiplayer world must not poll');
const battle = read('src/components/campaign/BattleArena.tsx');
assert.match(battle, /useRealtime\(\{campaignId,enabled:persistent&&multiplayer,world:false/);
assert.match(battle, /onRevision:notice=>\{if\(notice\.scope==='battle'\|\|notice\.scope==='encounter'\)/);
assert.doesNotMatch(battle, /setInterval\(\(\)=>void poll\(\),1000\)/, 'combat must not poll while realtime is healthy');

for (const [file, scope] of [
  ['src/pages/api/campaigns/[id]/lobby.ts', "'lobby'"],
  ['src/pages/api/campaigns/[id]/adventure/commands.ts', "'adventure'"],
  ['src/pages/api/campaigns/[id]/encounters/[encounterId].ts', "'battle'"],
]) {
  const source = read(file);
  assert(source.indexOf('await ') < source.indexOf(`publishRealtimeRevision(id,${scope}`), `${file} must publish only after its awaited authority service returns`);
}
assert.match(read('scripts/dev-realtime.sh'), /node --import tsx src\/server\/realtime\.ts/);
console.log('Realtime UI wiring, campaign/visit guards, bounded recovery, REST authority and post-commit invalidation contracts passed.');
