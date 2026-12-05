import { createServer } from 'node:http';
import next from 'next';
import { parse as parseCookie } from 'node:querystring';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/db';
import { requireCampaignMember } from '@/services/campaign-permissions';
import { moveWorldPresence, readWorldPresence } from '@/services/world-presence';
import { createRealtimeServer } from './realtime-core';
import { registerRealtimeServer, unregisterRealtimeServer } from './realtime-hub';

function cookies(header: string | undefined): Record<string, string> {
  if (!header) return {};
  const parsed = parseCookie(header, '; ', '=') as Record<string, string>;
  const result = { ...parsed };
  for (const key of Object.keys(parsed)) {
    const match = /^(.*)\.(\d+)$/.exec(key);
    if (!match) continue;
    const chunks = Object.keys(parsed).filter(candidate => candidate.startsWith(`${match[1]}.`))
      .sort((a, b) => Number(a.slice(match[1].length + 1)) - Number(b.slice(match[1].length + 1)));
    result[match[1]] = chunks.map(chunk => parsed[chunk]).join('');
    chunks.forEach(chunk => delete result[chunk]);
    break;
  }
  return result;
}

async function main() {
  const dev = process.env.NODE_ENV !== 'production';
  const port = Number(process.env.PORT ?? 3000);
  const hostname = process.env.REALTIME_HOST ?? '127.0.0.1';
  const baseUrl = process.env.NEXTAUTH_URL;
  if (!baseUrl) throw new Error('NEXTAUTH_URL is required to enforce the existing same-origin policy.');
  const origin = new URL(baseUrl).origin;
  const app = next({ dev, hostname, port, dir: process.cwd() });
  await app.prepare();
  const handler = app.getRequestHandler();
  const upgradeHandler = app.getUpgradeHandler();
  const server = createServer((request, response) => handler(request, response));
  const io = createRealtimeServer(server, {
    origin,
    async authenticate(request) {
      const req = { headers: request.headers, cookies: request.cookies ?? cookies(typeof request.headers.cookie === 'string' ? request.headers.cookie : undefined) };
      const res = { getHeader: () => undefined, setHeader: () => undefined };
      const session = await getServerSession(req as never, res as never, authOptions);
      return session?.user?.id ?? null;
    },
    async authorizeCampaign(userId, campaignId) {
      const access = await requireCampaignMember(userId, campaignId, db);
      if (access.campaign.playMode !== 'multiplayer') throw Object.assign(new Error('Active multiplayer access is required.'), { status: 403 });
      return { memberId: access.membership.id };
    },
    async readWorld(userId, campaignId) {
      const snapshot = await readWorldPresence(campaignId, userId);
      return { ...snapshot, revision: Math.max(0, ...snapshot.players.map(player => player.sequence)) };
    },
    async moveWorld(userId, campaignId, command) {
      const snapshot = await moveWorldPresence(campaignId, userId, command);
      if (!('players' in snapshot) || !snapshot.players) throw new Error('World move did not return an authoritative snapshot.');
      return { ...snapshot, revision: Math.max(0, ...snapshot.players.map(player => player.sequence)) };
    },
  });
  registerRealtimeServer(io);
  server.on('upgrade', (request, socket, head) => {
    if (request.url?.startsWith('/api/realtime/socket.io')) return;
    void upgradeHandler(request, socket, head);
  });
  server.listen(port, hostname, () => console.log(`Pokémon DnD realtime server listening at ${origin} (Socket.IO ${io.engine.clientsCount} clients)`));
  const shutdown = () => { unregisterRealtimeServer(io); io.close(() => server.close(() => process.exit(0))); };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

main().catch(error => { console.error('Unable to start realtime server:', error instanceof Error ? error.message : 'unknown error'); process.exitCode = 1; });
