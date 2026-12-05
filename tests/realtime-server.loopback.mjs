import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { io as createClient } from 'socket.io-client';
import { createRealtimeServer } from '../src/server/realtime-core.ts';

let origin = 'http://127.0.0.1:43127';
const campaignId = '00000000-0000-4000-8000-000000000001';
const otherCampaign = '00000000-0000-4000-8000-000000000002';
const accounts = new Map([
  ['alpha', { userId: 'user-alpha', memberId: 'member-alpha', campaignId }],
  ['bravo', { userId: 'user-bravo', memberId: 'member-bravo', campaignId }],
  ['charlie', { userId: 'user-charlie', memberId: 'member-charlie', campaignId }],
]);
const players = [
  { memberId: 'member-alpha', player: 'Alpha', pokemonId: 'pokemon-a', pokemon: 'Pikachu', number: 25, area: 'landing', x: 0, y: 0, sequence: 0, own: false },
  { memberId: 'member-bravo', player: 'Bravo', pokemonId: 'pokemon-b', pokemon: 'Eevee', number: 133, area: 'landing', x: 2, y: 0, sequence: 0, own: false },
  { memberId: 'member-charlie', player: 'Charlie', pokemonId: 'pokemon-c', pokemon: 'Squirtle', number: 7, area: 'landing', x: 5, y: 0, sequence: 0, own: false },
];
const state = { runId: 'run-1', visitId: 'visit-1', intervalMs: 1_000, expiresAfterSeconds: 12, players };
const asUser = cookie => accounts.get(cookie);
const snapshot = identity => {
  const list = state.players.map(player => ({ ...player, own: player.memberId === identity.memberId }));
  return { ...structuredClone(state), players: list, self: list.find(player => player.own), revision: Math.max(...list.map(player => player.sequence)) };
};
const dependencies = {
  origin,
  async authenticate(request) {
    const token = request.cookies?.session ?? /(?:^|;\s*)session=([^;]+)/.exec(String(request.headers.cookie ?? ''))?.[1];
    return asUser(token)?.userId ?? null;
  },
  async authorizeCampaign(userId, id) {
    const account = [...accounts.values()].find(value => value.userId === userId && value.campaignId === id);
    if (!account) throw Object.assign(new Error('membership required'), { status: 403 });
    return { memberId: account.memberId };
  },
  async readWorld(userId, id) {
    const account = [...accounts.values()].find(value => value.userId === userId && value.campaignId === id);
    if (!account) throw Object.assign(new Error('membership required'), { status: 403 });
    return snapshot(account);
  },
  async moveWorld(userId, id, command) {
    const account = [...accounts.values()].find(value => value.userId === userId && value.campaignId === id);
    if (!account) throw Object.assign(new Error('membership required'), { status: 403 });
    const player = state.players.find(value => value.memberId === account.memberId);
    if (command.sequence !== player.sequence + 1) throw Object.assign(new Error('Movement is out of sequence. Refresh your presence.'), { status: 409 });
    const offset = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const [dx, dy] = offset[command.direction] ?? [0, 0];
    const x = player.x + dx, y = player.y + dy;
    if (x < 0 || y < 0 || state.players.some(other => other.memberId !== player.memberId && other.area === player.area && other.x === x && other.y === y)) {
      throw Object.assign(new Error('Another Pokemon occupies that tile.'), { status: 409 });
    }
    Object.assign(player, { x, y, sequence: command.sequence });
    return snapshot(account);
  },
};

function connect({ token, campaign = campaignId, requestOrigin = origin } = {}) {
  return createClient(origin, {
    path: '/api/realtime/socket.io', transports: ['websocket'], forceNew: true, reconnection: false, timeout: 1_000,
    auth: { campaignId: campaign }, extraHeaders: { ...(token ? { Cookie: `session=${token}` } : {}), Origin: requestOrigin },
  });
}
function waitFor(eventSource, event, timeoutMs = 1_500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { eventSource.off(event, onEvent); reject(new Error(`Timed out waiting for ${event}`)); }, timeoutMs);
    const onEvent = value => { clearTimeout(timer); resolve(value); };
    eventSource.once(event, onEvent);
  });
}
function connectionResult(socket) {
  return new Promise(resolve => {
    if (socket.connected) { resolve({ ok: true }); return; }
    socket.once('connect', () => resolve({ ok: true }));
    socket.once('connect_error', error => resolve({ ok: false, error }));
  });
}
function ack(socket, event, ...args) {
  return new Promise(resolve => socket.emit(event, ...args, resolve));
}
async function connectAccepted(options) {
  const socket = connect(options), result = await connectionResult(socket);
  assert.equal(result.ok, true, result.error?.message ?? 'socket connection rejected');
  return socket;
}

const httpServer = createServer();
await new Promise(resolve => httpServer.listen(0, '127.0.0.1', resolve));
const port = httpServer.address().port;
const testOrigin = `http://127.0.0.1:${port}`;
dependencies.origin = testOrigin;
const io = createRealtimeServer(httpServer, dependencies);
const base = `http://127.0.0.1:${port}`;
const originalOrigin = origin;
origin = base;
const sockets = [];
try {
  const unauthorized = connect({ campaign: campaignId, requestOrigin: base });
  sockets.push(unauthorized);
  assert.equal((await connectionResult(unauthorized)).ok, false, 'unauthenticated sockets must be rejected');

  const wrongOrigin = connect({ token: 'alpha', campaign: campaignId, requestOrigin: 'http://evil.invalid' });
  sockets.push(wrongOrigin);
  assert.equal((await connectionResult(wrongOrigin)).ok, false, 'wrong Origin must be rejected');

  const wrongRoom = connect({ token: 'alpha', campaign: otherCampaign, requestOrigin: base });
  sockets.push(wrongRoom);
  assert.equal((await connectionResult(wrongRoom)).ok, false, 'campaign membership must gate room entry');

  const alpha = await connectAccepted({ token: 'alpha', requestOrigin: base }); sockets.push(alpha);
  const bravo = await connectAccepted({ token: 'bravo', requestOrigin: base }); sockets.push(bravo);
  const charlie = await connectAccepted({ token: 'charlie', requestOrigin: base }); sockets.push(charlie);
  const joined = await Promise.all([alpha, bravo, charlie].map(socket => ack(socket, 'world:join')));
  assert(joined.every(result => result.ok && result.data.players.length === 3), 'all three independent clients must receive the shared visit snapshot');
  assert.deepEqual(joined.map(result => result.data.self.memberId).sort(), ['member-alpha', 'member-bravo', 'member-charlie']);
  assert(joined.every(result => result.data.players.filter(player => player.own).length === 1), 'each snapshot must personalize its own avatar');

  assert.equal((await ack(alpha, 'world:join', { malformed: true })).error.code, 'invalid_payload', 'join rejects an unexpected payload');
  assert.equal((await ack(alpha, 'world:heartbeat', { malformed: true })).error.code, 'invalid_payload', 'heartbeat rejects an unexpected payload');
  await new Promise(resolve => { alpha.emit('world:join', { malformed: true }); setTimeout(resolve, 25); });
  await new Promise(resolve => { alpha.emit('world:heartbeat', { malformed: true }); setTimeout(resolve, 25); });
  assert.equal(alpha.connected, true, 'missing ack callback must not throw or disconnect the sender');
  assert.equal((await ack(alpha, 'world:join')).ok, true, 'healthy traffic continues after malformed ack-less event');

  const heartbeats = await Promise.all(Array.from({ length: 6 }, () => ack(alpha, 'world:heartbeat')));
  assert(heartbeats.slice(0, 5).every(result => result.ok), 'presence heartbeats below the bound must succeed');
  assert.equal(heartbeats[5].error.code, 'rate_limited', 'presence heartbeat rate must be bounded');

  const invalid = await ack(alpha, 'world:move', { kind: 'move', sequence: 1, direction: 'right', x: 99, userId: 'user-bravo' });
  assert.equal(invalid.ok, false); assert.equal(invalid.error.code, 'invalid_payload', 'identity and coordinates must be rejected');
  assert.equal((await ack(alpha, 'world:move', null)).error.code, 'invalid_payload', 'malformed move payload is acknowledged safely');
  await new Promise(resolve => { alpha.emit('world:move', { kind: 'move', sequence: 77, direction: 'right' }); setTimeout(resolve, 25); });
  assert.equal(alpha.connected, true, 'move without ack callback must not throw or disconnect the sender');

  let committedPeer;
  const peerEvent = waitFor(bravo, 'world:committed').then(value => { committedPeer = value; return value; });
  const started = performance.now();
  const moved = await ack(alpha, 'world:move', { kind: 'move', sequence: 1, direction: 'right' });
  const ackMs = performance.now() - started;
  assert.equal(moved.ok, true, JSON.stringify(moved.error));
  const broadcast = await peerEvent;
  assert(committedPeer && broadcast.players.some(player => player.memberId === 'member-alpha' && player.x === 1));
  assert.equal(broadcast.players.find(player => player.memberId === 'member-alpha').own, false);

  const collision = await ack(bravo, 'world:move', { kind: 'move', sequence: 1, direction: 'left' });
  assert.equal(collision.ok, false); assert.equal(collision.error.code, 'conflict');
  const replay = await ack(alpha, 'world:move', { kind: 'move', sequence: 1, direction: 'right' });
  assert.equal(replay.ok, false); assert.equal(replay.error.code, 'stale_sequence', 'replayed movement sequence must be rejected');

  const revisionNotices = [];
  alpha.on('scope:revision', notice => revisionNotices.push(notice));
  io.publishRevisionNotice(campaignId, 'battle', 8);
  io.publishRevisionNotice(campaignId, 'battle', 7);
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(revisionNotices.map(notice => notice.revision), [8], 'scoped revisions must ignore stale notices');

  alpha.disconnect();
  const reconnect = await connectAccepted({ token: 'alpha', requestOrigin: base }); sockets.push(reconnect);
  const rejoined = await ack(reconnect, 'world:join');
  assert.equal(rejoined.ok, true); assert.equal(rejoined.data.self.x, 1); assert.equal(rejoined.data.self.sequence, 1, 'reconnect must resync from committed authoritative position');
  console.log(JSON.stringify({ result: 'PASS', clients: 3, unauthorized: 'rejected', wrongOrigin: 'rejected', wrongRoom: 'rejected', stale: 'rejected', replay: 'rejected', collision: 'rejected', reconnect: 'authoritative resync', movementAckMs: Number(ackMs.toFixed(2)), measurements: 'loopback Node + real Socket.IO transport; fixture authority, no database' }, null, 2));
} finally {
  for (const socket of sockets) socket.disconnect();
  await new Promise(resolve => io.close(resolve));
  origin = originalOrigin;
}
