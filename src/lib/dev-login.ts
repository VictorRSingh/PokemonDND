import type { IncomingMessage } from 'node:http';

export const devTrainerAccounts = [
  { id: 'dev-test-trainer-001', name: 'Test Trainer' },
  { id: 'dev-test-trainer-002', name: 'Test Trainer 2' },
] as const;

export type DevTrainerId = (typeof devTrainerAccounts)[number]['id'];

export function resolveDevTrainerId(value: unknown): DevTrainerId | undefined {
  if (value === undefined) return devTrainerAccounts[0].id;
  return devTrainerAccounts.find(account => account.id === value)?.id;
}

const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const loopbackPeers = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export function devLoginOrigin(req: IncomingMessage): URL | undefined {
  if (process.env.NODE_ENV !== 'development' || process.env.ENABLE_DEV_LOGIN !== 'true') return;
  const configured = process.env.NEXTAUTH_URL;
  if (!configured || !loopbackPeers.has(req.socket.remoteAddress ?? '')) return;
  try {
    const url = new URL(configured);
    const forwarded = req.headers['x-forwarded-host'];
    if ((url.protocol === 'http:' || url.protocol === 'https:') && loopbackHosts.has(url.hostname)
        && req.headers.host === url.host && (!forwarded || forwarded === url.host)) return url;
  } catch { return; }
}
