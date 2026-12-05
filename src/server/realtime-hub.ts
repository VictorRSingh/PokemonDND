import type { RealtimeScope } from '@/lib/realtime-protocol';
import type { RealtimeServer } from './realtime-core';

type RealtimeGlobal = typeof globalThis & { __pokemonDndRealtimeServer?: RealtimeServer };
const runtime = globalThis as RealtimeGlobal;

/** The app and custom-server bundles share this process-global publisher seam. */
export function registerRealtimeServer(server: RealtimeServer) {
  runtime.__pokemonDndRealtimeServer = server;
}

export function unregisterRealtimeServer(server: RealtimeServer) {
  if (runtime.__pokemonDndRealtimeServer === server) delete runtime.__pokemonDndRealtimeServer;
}

/** Call only after the owning REST transaction commits. Clients still re-read REST state. */
export function publishRealtimeRevision(campaignId: string, scope: RealtimeScope, revision: number, sourceKey?: string) {
  runtime.__pokemonDndRealtimeServer?.publishRevisionNotice(campaignId, scope, revision, sourceKey);
}
