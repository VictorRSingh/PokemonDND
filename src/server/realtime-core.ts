import { Server } from 'socket.io';
import type { Server as HttpServer } from 'node:http';
import { ZodError } from 'zod';
import { realtimeJoinSchema, realtimeScopes, realtimeWorldCommandSchema, type ClientToServerEvents, type InterServerEvents, type RealtimeAck, type RealtimeError, type RealtimeScope, type ServerToClientEvents, type SocketData, type WorldSnapshot } from '@/lib/realtime-protocol';

type RequestLike = { headers: Record<string, string | string[] | undefined>; cookies?: Record<string, string> };
type CampaignAccess = { memberId: string };
export type RealtimeDependencies = {
  authenticate(request: RequestLike): Promise<string | null>;
  authorizeCampaign(userId: string, campaignId: string): Promise<CampaignAccess>;
  readWorld(userId: string, campaignId: string): Promise<WorldSnapshot>;
  moveWorld(userId: string, campaignId: string, command: ReturnType<typeof realtimeWorldCommandSchema.parse>): Promise<WorldSnapshot>;
  origin: string;
};
export type RealtimeServer = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData> & {
  publishRevisionNotice(campaignId: string, scope: RealtimeScope, revision: number, sourceKey?: string): void;
};

const CAMPAIGN_ROOM = (id: string) => `campaign:${id}`;
const WORLD_ROOM = (id: string, runId: string, visitId: string) => `world:${id}:${runId}:${visitId}`;
const LIMIT_WINDOW_MS = 5_000;
const LIMIT_EVENTS = 30;
const LIMIT_MOVES = 40;
const MAX_CAMPAIGN_CONNECTIONS = 30;

function originAllowed(request: RequestLike, expected: string) {
  const supplied = request.headers.origin;
  if (typeof supplied !== 'string') return false;
  try { return new URL(supplied).origin === new URL(expected).origin && supplied === new URL(expected).origin; }
  catch { return false; }
}

function apiError(error: unknown): RealtimeError {
  if (error instanceof ZodError) return { code: 'invalid_payload', message: 'Invalid realtime payload.' };
  const status = typeof error === 'object' && error !== null && 'status' in error ? Number((error as { status: unknown }).status) : 0;
  const message = error instanceof Error ? error.message : '';
  if (status === 401) return { code: 'unauthenticated', message: 'Authentication required.' };
  if (status === 403 || status === 404) return { code: 'forbidden', message: 'Active campaign membership is required.' };
  if (status === 429 || /too quickly/i.test(message)) return { code: 'rate_limited', message: 'Movement is arriving too quickly.', retryAfterMs: 150 };
  if (/sequence|presence expired|changed on another device/i.test(message)) return { code: 'stale_sequence', message: message || 'The command is stale. Resynchronize before retrying.' };
  if (status === 409) return { code: 'conflict', message: /occupied|tile|doorway|crossed|reach/i.test(message) ? message : 'The command conflicts with current authoritative state.' };
  if (/active multiplayer|campaign must be active/i.test(message)) return { code: 'forbidden', message: 'This campaign is not available for realtime play.' };
  if (/Bellwater|exploration|Pokemon|Pokémon|tile|doorway|scene|encounter/i.test(message)) return { code: 'unavailable', message };
  return { code: 'internal', message: 'Realtime request failed.' };
}

function fail<T>(ack: (result: RealtimeAck<T>) => void, error: unknown) {
  ack({ ok: false, error: apiError(error) });
}
function ackFrom(args: unknown[]): ((result: RealtimeAck<WorldSnapshot>) => void) | undefined {
  const candidate = args.at(-1);
  return typeof candidate === 'function' ? candidate as (result: RealtimeAck<WorldSnapshot>) => void : undefined;
}
function invalidPayload(ack: ((result: RealtimeAck<WorldSnapshot>) => void) | undefined) {
  ack?.({ ok: false, error: { code: 'invalid_payload', message: 'Invalid realtime payload.' } });
}

export function createRealtimeServer(httpServer: HttpServer, dependencies: RealtimeDependencies): RealtimeServer {
  const io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(httpServer, {
    path: '/api/realtime/socket.io',
    serveClient: false,
    maxHttpBufferSize: 64 * 1024,
    pingInterval: 20_000,
    pingTimeout: 15_000,
    allowRequest: (request, done) => done(null, originAllowed(request as RequestLike, dependencies.origin)),
  }) as RealtimeServer;
  const campaignConnections = new Map<string, Set<string>>();

  io.use(async (socket, next) => {
    if (!originAllowed(socket.request as RequestLike, dependencies.origin)) {
      const error = new Error('Invalid origin'); (error as Error & { data?: unknown }).data = { code: 'invalid_origin' }; next(error); return;
    }
    try {
      const userId = await dependencies.authenticate(socket.request as RequestLike);
      if (!userId) { const error = new Error('Authentication required'); (error as Error & { data?: unknown }).data = { code: 'unauthenticated' }; next(error); return; }
      const parsed = realtimeJoinSchema.parse({ campaignId: socket.handshake.auth?.campaignId ?? socket.handshake.query.campaignId });
      const access = await dependencies.authorizeCampaign(userId, parsed.campaignId);
      socket.data.userId = userId; socket.data.campaignId = parsed.campaignId; socket.data.memberId = access.memberId;
      next();
    } catch (error) {
      const mapped = apiError(error); const connectionError = new Error(mapped.message) as Error & { data?: unknown };
      connectionError.data = { code: mapped.code }; next(connectionError);
    }
  });

  io.on('connection', (socket) => {
    const campaignSockets = campaignConnections.get(socket.data.campaignId) ?? new Set<string>();
    if (campaignSockets.size >= MAX_CAMPAIGN_CONNECTIONS) { socket.disconnect(true); return; }
    campaignSockets.add(socket.id); campaignConnections.set(socket.data.campaignId, campaignSockets);
    socket.join(CAMPAIGN_ROOM(socket.data.campaignId));
    const buckets = new Map<string, number[]>();
    const rateCheck = (event: string, limit: number) => {
      const now = Date.now(), times = (buckets.get(event) ?? []).filter(time => now - time < LIMIT_WINDOW_MS);
      if (times.length >= limit) { buckets.set(event, times); return false; }
      times.push(now); buckets.set(event, times); return true;
    };
    let joined = false;
    const installSnapshot = (snapshot: WorldSnapshot) => {
      const nextRoom = WORLD_ROOM(socket.data.campaignId, snapshot.runId, snapshot.visitId);
      if (socket.data.worldRoom && socket.data.worldRoom !== nextRoom) socket.leave(socket.data.worldRoom);
      socket.data.worldRoom = nextRoom; socket.join(nextRoom); joined = true;
    };
    const sendSnapshot = (snapshot: WorldSnapshot, event: 'world:snapshot' | 'world:committed') => {
      installSnapshot(snapshot);
      for (const peer of io.sockets.sockets.values()) {
        if (peer.data.worldRoom !== socket.data.worldRoom) continue;
        const personalized = { ...snapshot, players: snapshot.players.map(player => ({ ...player, own: player.memberId === peer.data.memberId })), self: snapshot.players.find(player => player.memberId === peer.data.memberId) ?? snapshot.self };
        peer.emit(event, personalized);
      }
    };
    const requireRoom = (ack: (result: RealtimeAck<WorldSnapshot>) => void) => {
      if (!rateCheck('world:join', LIMIT_EVENTS)) { ack({ ok: false, error: { code: 'rate_limited', message: 'Too many realtime requests.', retryAfterMs: LIMIT_WINDOW_MS } }); return false; }
      return true;
    };

    socket.on('world:join', async (...args: unknown[]) => {
      const ack = ackFrom(args);
      if (!ack) return;
      if (args.length !== 1) { invalidPayload(ack); return; }
      if (!requireRoom(ack)) return;
      try { const snapshot = await dependencies.readWorld(socket.data.userId, socket.data.campaignId); sendSnapshot(snapshot, 'world:snapshot'); ack({ ok: true, data: snapshot }); }
      catch (error) { fail(ack, error); }
    });
    socket.on('world:heartbeat', async (...args: unknown[]) => {
      const ack = ackFrom(args);
      if (!ack) return;
      if (args.length !== 1) { invalidPayload(ack); return; }
      if (!joined) { ack({ ok: false, error: { code: 'unavailable', message: 'Join the world before sending presence heartbeats.' } }); return; }
      if (!rateCheck('world:heartbeat', 5)) { ack({ ok: false, error: { code: 'rate_limited', message: 'Presence heartbeat is arriving too quickly.', retryAfterMs: 1_000 } }); return; }
      try { const snapshot = await dependencies.readWorld(socket.data.userId, socket.data.campaignId); sendSnapshot(snapshot, 'world:snapshot'); ack({ ok: true, data: snapshot }); }
      catch (error) { fail(ack, error); }
    });
    socket.on('world:move', async (...args: unknown[]) => {
      const ack = ackFrom(args);
      if (!ack) return;
      if (args.length !== 2) { invalidPayload(ack); return; }
      const payload = args[0];
      if (!joined || !socket.data.worldRoom) { ack({ ok: false, error: { code: 'unavailable', message: 'Join the world before moving.' } }); return; }
      if (!rateCheck('world:move', LIMIT_MOVES)) { ack({ ok: false, error: { code: 'rate_limited', message: 'Movement is arriving too quickly.', retryAfterMs: 150 } }); return; }
      try {
        const command = realtimeWorldCommandSchema.parse(payload);
        const snapshot = await dependencies.moveWorld(socket.data.userId, socket.data.campaignId, command);
        if (!snapshot.players.some(player => player.memberId === socket.data.memberId)) throw new Error('Player presence is unavailable.');
        sendSnapshot(snapshot, 'world:committed'); ack({ ok: true, data: snapshot });
      } catch (error) { fail(ack, error); }
    });

    const membershipTimer = setInterval(async () => {
      try { await dependencies.authorizeCampaign(socket.data.userId, socket.data.campaignId); }
      catch {
        socket.emit('realtime:disconnect', { reason: 'membership_changed' });
        socket.disconnect(true);
      }
    }, 15_000);
    membershipTimer.unref?.();
    socket.on('disconnect', () => {
      clearInterval(membershipTimer);
      campaignSockets.delete(socket.id);
      if (!campaignSockets.size) campaignConnections.delete(socket.data.campaignId);
    });
  });

  const lastRevision = new Map<string, number>();
  io.publishRevisionNotice = (campaignId, scope, revision, sourceKey) => {
    if (!realtimeScopes.includes(scope) || !Number.isSafeInteger(revision) || revision < 0) return;
    const key = `${campaignId}:${scope}:${sourceKey ?? 'campaign'}`, current = lastRevision.get(key) ?? -1;
    if (revision <= current) return;
    lastRevision.set(key, revision);
    if (lastRevision.size > 5_000) lastRevision.delete(lastRevision.keys().next().value!);
    io.to(CAMPAIGN_ROOM(campaignId)).emit('scope:revision', { campaignId, scope, revision });
  };
  return io;
}
