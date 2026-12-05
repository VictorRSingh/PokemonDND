import { randomUUID } from 'node:crypto';
import { authOptions } from '@/lib/auth';

import { resolveDevTrainerId, type DevTrainerId } from '@/lib/dev-login';
const sessionSeconds = 60 * 60;

export async function createDevTrainerSession(origin: URL, userId: DevTrainerId = 'dev-test-trainer-001'): Promise<string | undefined> {
  if (!resolveDevTrainerId(userId)) return;
  const { adapter } = authOptions;
  if (!adapter?.getUser || !adapter.createSession || authOptions.session?.strategy !== 'database') {
    throw Error('Development login requires the database session adapter.');
  }
  const user = await adapter.getUser(userId);
  if (!user) return;

  const sessionToken = randomUUID();
  const maxAge = Math.min(sessionSeconds, authOptions.session.maxAge ?? sessionSeconds);
  const expires = new Date(Date.now() + maxAge * 1000);
  await adapter.createSession({ sessionToken, userId, expires });

  // Match NextAuth's database session cookie name and defaults for this origin.
  const secure = authOptions.useSecureCookies ?? origin.protocol === 'https:';
  const name = secure ? '__Secure-next-auth.session-token' : 'next-auth.session-token';
  return `${name}=${sessionToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}; Expires=${expires.toUTCString()}${secure ? '; Secure' : ''}`;
}
