import type { IncomingMessage } from 'node:http';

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
