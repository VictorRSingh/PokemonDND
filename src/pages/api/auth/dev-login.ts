import type { NextApiRequest, NextApiResponse } from 'next';
import { devLoginOrigin, resolveDevTrainerId } from '@/lib/dev-login';

export default async function devLogin(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  const origin = devLoginOrigin(req);
  if (!origin) { res.status(404).end(); return; }
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); res.status(405).end(); return; }
  if (req.headers.origin !== origin.origin || req.headers['sec-fetch-site'] === 'cross-site') {
    res.status(403).send('Open the development sign-in page on the configured local origin.');
    return;
  }

  const userId = resolveDevTrainerId(req.body?.trainer);
  if (!userId) { res.status(400).send('Unknown development Test Trainer account.'); return; }

  try {
    const { createDevTrainerSession } = await import('@/services/dev-login');
    const cookie = await createDevTrainerSession(origin, userId);
    if (!cookie) { res.status(404).send('The development Test Trainer account is missing.'); return; }
    res.setHeader('Set-Cookie', cookie);
    res.redirect(303, '/campaigns');
  } catch {
    res.status(500).send('The development session could not be created.');
  }
}
