import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, RealtimeAck, RealtimeError, RealtimeScope, RevisionNotice, ServerToClientEvents, WorldSnapshot } from '@/lib/realtime-protocol';

export type RealtimeStatus = 'disabled' | 'connecting' | 'connected' | 'reconnecting' | 'offline';
export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
export type UseRealtimeOptions = {
  campaignId?: string;
  enabled?: boolean;
  world?: boolean;
  worldScope?: string;
  heartbeatMs?: number;
  fallbackMs?: number;
  fallbackLimit?: number;
  onWorldSnapshot?: (snapshot: WorldSnapshot) => void;
  onRevision?: (notice: RevisionNotice) => void;
  onFallbackSync?: () => Promise<void> | void;
  onMoveFallback?: (command: Parameters<UseRealtimeResult['move']>[0]) => Promise<RealtimeAck<WorldSnapshot>>;
};
export type UseRealtimeResult = {
  status: RealtimeStatus;
  error: RealtimeError | null;
  world: WorldSnapshot | null;
  socket: RealtimeSocket | null;
  joinWorld(): Promise<RealtimeAck<WorldSnapshot>>;
  move(command: { kind: 'move'; sequence: number; direction: 'up' | 'down' | 'left' | 'right' } | { kind: 'door'; sequence: number; key: string }): Promise<RealtimeAck<WorldSnapshot>>;
};

/** Same-origin transport only. Join/resume returns a fresh authority snapshot; heartbeats only refresh presence. */
export function useRealtime(options: UseRealtimeOptions): UseRealtimeResult {
  const enabled = options.enabled !== false && Boolean(options.campaignId);
  const [status, setStatus] = useState<RealtimeStatus>(enabled ? 'connecting' : 'disabled');
  const [error, setError] = useState<RealtimeError | null>(null);
  const [world, setWorld] = useState<WorldSnapshot | null>(null);
  const socketRef = useRef<RealtimeSocket | null>(null);
  const worldRef = useRef<WorldSnapshot | null>(null);
  const joinedWorldScope = useRef('');
  const acceptWorldRef = useRef<(snapshot: WorldSnapshot) => void>(() => undefined);
  const callbacks = useRef(options);
  callbacks.current = options;

  useEffect(() => {
    if (!enabled || !options.campaignId) { setStatus('disabled'); setWorld(null); worldRef.current = null; return; }
    joinedWorldScope.current = '';
    let alive = true, fallbackCount = 0, fallbackInFlight = false, heartbeat: ReturnType<typeof setInterval> | undefined, fallback: ReturnType<typeof setInterval> | undefined;
    const socket: RealtimeSocket = io({ path: '/api/realtime/socket.io', auth: { campaignId: options.campaignId }, autoConnect: true, reconnection: true, reconnectionDelay: 500, reconnectionDelayMax: 5_000, timeout: 8_000 });
    socketRef.current = socket;
    let acceptedScope = '', acceptedRevision = -1;
    const acceptWorld = (snapshot: WorldSnapshot) => {
      if (!alive || callbacks.current.world === false || snapshot.self.memberId !== snapshot.players.find(player => player.own)?.memberId) return;
      const scope = `${snapshot.runId}:${snapshot.visitId}`;
      if (callbacks.current.worldScope && callbacks.current.worldScope !== scope) return;
      if (scope === acceptedScope && snapshot.revision < acceptedRevision) return;
      if (scope !== acceptedScope) { acceptedScope = scope; acceptedRevision = -1; }
      acceptedRevision = snapshot.revision;
      worldRef.current = snapshot; setWorld(snapshot); setError(null); callbacks.current.onWorldSnapshot?.(snapshot);
    };
    acceptWorldRef.current = acceptWorld;
    const startFallback = () => {
      if (fallback) return;
      fallback = setInterval(async () => {
        if (fallbackInFlight) return;
        if (fallbackCount >= (callbacks.current.fallbackLimit ?? 6)) { clearInterval(fallback); fallback = undefined; setStatus('offline'); return; }
        fallbackCount++; fallbackInFlight = true;
        try { await callbacks.current.onFallbackSync?.(); } catch { /* retain last confirmed state */ }
        finally { fallbackInFlight = false; }
      }, Math.max(2_000, callbacks.current.fallbackMs ?? 5_000));
    };
    const onConnect = () => {
      setStatus('connected'); fallbackCount = 0;
      if (callbacks.current.world !== false) {
        joinedWorldScope.current = `${callbacks.current.campaignId}:${callbacks.current.worldScope ?? ''}`;
        socket.emit('world:join', result => { if (result.ok) acceptWorld(result.data); else setError(result.error); });
      }
      if (fallback) clearInterval(fallback); fallback = undefined;
      if (heartbeat) clearInterval(heartbeat);
      if (callbacks.current.world !== false) heartbeat = setInterval(() => socket.emit('world:heartbeat', result => { if (result.ok) acceptWorld(result.data); else setError(result.error); }), Math.max(1_500, callbacks.current.heartbeatMs ?? 4_000));
    };
    const onDisconnect = () => {
      setStatus('reconnecting');
      if (heartbeat) clearInterval(heartbeat); heartbeat = undefined;
      startFallback();
    };
    const onConnectError = (cause: Error & { data?: { code?: string } }) => {
      const code = cause.data?.code;
      setError({ code: code === 'invalid_origin' ? 'invalid_origin' : code === 'forbidden' ? 'forbidden' : code === 'unauthenticated' ? 'unauthenticated' : 'unavailable', message: cause.message || 'Realtime connection failed.' });
      setStatus('reconnecting');
      startFallback();
    };
    socket.on('connect', onConnect); socket.on('disconnect', onDisconnect); socket.on('connect_error', onConnectError);
    socket.on('world:snapshot', acceptWorld); socket.on('world:committed', acceptWorld);
    socket.on('scope:revision', (notice: RevisionNotice) => { if (notice.campaignId === callbacks.current.campaignId) callbacks.current.onRevision?.(notice); });
    socket.on('realtime:disconnect', () => { setStatus('offline'); socket.disconnect(); });
    return () => {
      alive = false; if (heartbeat) clearInterval(heartbeat); if (fallback) clearInterval(fallback);
      socket.removeAllListeners(); socket.disconnect(); socketRef.current = null;
    };
  }, [enabled, options.campaignId]);

  useEffect(() => {
    if (!enabled || !options.campaignId || options.world === false || status !== 'connected') return;
    const key = `${options.campaignId}:${options.worldScope ?? ''}`;
    if (joinedWorldScope.current === key) return;
    joinedWorldScope.current = key;
    const socket = socketRef.current;
    if (socket?.connected) socket.emit('world:join', result => { if (result.ok) acceptWorldRef.current(result.data); else setError(result.error); });
  }, [enabled, options.campaignId, options.world, options.worldScope, status]);

  const request = useCallback(<T,>(send: (socket: RealtimeSocket, ack: (result: RealtimeAck<T>) => void) => void) => new Promise<RealtimeAck<T>>(resolve => {
    const socket = socketRef.current;
    if (!socket?.connected) { resolve({ ok: false, error: { code: 'unavailable', message: 'Realtime connection is not ready.' } }); return; }
    const timer = setTimeout(() => {
      const result: RealtimeAck<T> = { ok: false, error: { code: 'unavailable', message: 'Realtime acknowledgement timed out. Resynchronize before retrying this command.' } };
      setError(result.error); resolve(result);
    }, 8_000);
    send(socket, result => { clearTimeout(timer); if (!result.ok) setError(result.error); else setError(null); resolve(result); });
  }), []);
  const joinWorld = useCallback(() => request<WorldSnapshot>((socket, ack) => socket.emit('world:join', ack)), [request]);
  const move = useCallback((command: Parameters<UseRealtimeResult['move']>[0]) => {
    const preferLatest = (result: RealtimeAck<WorldSnapshot>): RealtimeAck<WorldSnapshot> => {
      if (!result.ok) return result;
      const latest = worldRef.current;
      return latest && latest.runId === result.data.runId && latest.visitId === result.data.visitId && latest.revision > result.data.revision
        ? { ok: true, data: latest } : result;
    };
    if (!socketRef.current?.connected) {
      const fallback = callbacks.current.onMoveFallback;
      if (fallback) return fallback(command).then(result => { const latest=preferLatest(result); if (latest.ok) setError(null); else setError(latest.error); return latest; }).catch(() => {
        const result: RealtimeAck<WorldSnapshot> = { ok: false, error: { code: 'unavailable', message: 'REST movement fallback failed.' } };
        setError(result.error); return result;
      });
    }
    return request<WorldSnapshot>((socket, ack) => socket.emit('world:move', command, ack)).then(preferLatest);
  }, [request]);
  return { status: enabled ? status : 'disabled', error, world, socket: socketRef.current, joinWorld, move };
}

export const realtimeInvalidationScopes: readonly RealtimeScope[] = ['lobby', 'adventure', 'encounter', 'battle'];
