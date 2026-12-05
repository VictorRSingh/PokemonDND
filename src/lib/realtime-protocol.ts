import { z } from 'zod';

export const realtimeScopes = ['lobby', 'adventure', 'encounter', 'battle'] as const;
export type RealtimeScope = typeof realtimeScopes[number];

export const realtimeJoinSchema = z.object({ campaignId: z.string().uuid() }).strict();
export const realtimeWorldCommandSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('move'), sequence: z.number().int().nonnegative(), direction: z.enum(['up', 'down', 'left', 'right']) }).strict(),
  z.object({ kind: z.literal('door'), sequence: z.number().int().nonnegative(), key: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/) }).strict(),
]);

export type RealtimeErrorCode = 'unauthenticated' | 'invalid_origin' | 'invalid_payload' | 'forbidden' | 'stale_sequence' | 'conflict' | 'rate_limited' | 'unavailable' | 'internal';
export type RealtimeError = { code: RealtimeErrorCode; message: string; retryAfterMs?: number };
export type RealtimeAck<T> = { ok: true; data: T } | { ok: false; error: RealtimeError };

export type WorldPlayer = { memberId: string; player: string; pokemonId: string; pokemon: string; number: number; area: string; x: number; y: number; sequence: number; own: boolean };
export type WorldSnapshot = { runId: string; visitId: string; intervalMs: number; expiresAfterSeconds: number; self: WorldPlayer; players: WorldPlayer[]; revision: number };
export type WorldMoveReceipt = WorldSnapshot;
export type RevisionNotice = { campaignId: string; scope: RealtimeScope; revision: number };
export type DisconnectNotice = { reason: 'membership_changed' | 'campaign_unavailable' };

export interface ClientToServerEvents {
  'world:join': (ack: (result: RealtimeAck<WorldSnapshot>) => void) => void;
  'world:heartbeat': (ack: (result: RealtimeAck<WorldSnapshot>) => void) => void;
  'world:move': (command: unknown, ack: (result: RealtimeAck<WorldMoveReceipt>) => void) => void;
}
export interface ServerToClientEvents {
  'world:snapshot': (snapshot: WorldSnapshot) => void;
  'world:committed': (snapshot: WorldSnapshot) => void;
  'scope:revision': (notice: RevisionNotice) => void;
  'realtime:disconnect': (notice: DisconnectNotice) => void;
}
export interface InterServerEvents {}
export interface SocketData { userId: string; campaignId: string; memberId: string; worldRoom?: string; }
