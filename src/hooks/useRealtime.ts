import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, RealtimeAck, RealtimeError, RealtimeScope, RevisionNotice, ServerToClientEvents, WorldSnapshot } from '@/lib/realtime-protocol';

export type RealtimeStatus = 'disabled' | 'connecting' | 'connected' | 'reconnecting' | 'offline';
export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
export type UseRealtimeOptions = {
  campaignId?: string;
  enabled?: boolean;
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
  const callbacks = useRef(options);
  callbacks.current = options;

  useEffect(() => {
    if (!enabled || !options.campaignId) { setStatus('disabled'); setWorld(null); return; }
    let alive = true, fallbackCount = 0, heartbeat: ReturnType<typeof setInterval> | undefined, fallback: ReturnType<typeof setInterval> | undefined;
    const socket: RealtimeSocket = io({ path: '/api/realtime/socket.io', auth: { campaignId: options.campaignId }, autoConnect: true, reconnection: true, reconnectionDelay: 500, reconnectionDelayMax: 5_000, timeout: 8_000 });
    socketRef.current = socket;
    const acceptWorld = (snapshot: WorldSnapshot) => { if (!alive) return; setWorld(snapshot); setError(null); callbacks.current.onWorldSnapshot?.(snapshot); };
    const startFallback = () => {
      if (fallback) return;
      fallback = setInterval(async () => {
        if (fallbackCount >= (callbacks.current.fallbackLimit ?? 6)) { clearInterval(fallback); fallback = undefined; setStatus('offline'); return; }
        fallbackCount++;
        try { await callbacks.current.onFallbackSync?.(); } catch { /* retain last confirmed state */ }
      }, Math.max(2_000, callbacks.current.fallbackMs ?? 5_000));
    };
    const onConnect = () => {
      setStatus('connected'); fallbackCount = 0;
      socket.emit('world:join', result => { if (result.ok) acceptWorld(result.data); else setError(result.error); });
      if (fallback) clearInterval(fallback); fallback = undefined;
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = setInterval(() => socket.emit('world:heartbeat', result => { if (result.ok) acceptWorld(result.data); else setError(result.error); }), Math.max(1_500, callbacks.current.heartbeatMs ?? 4_000));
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
    socket.on('scope:revision', (notice: RevisionNotice) => callbacks.current.onRevision?.(notice));
    socket.on('realtime:disconnect', () => { setStatus('offline'); socket.disconnect(); });
    return () => {
      alive = false; if (heartbeat) clearInterval(heartbeat); if (fallback) clearInterval(fallback);
      socket.removeAllListeners(); socket.disconnect(); socketRef.current = null;
    };
  }, [enabled, options.campaignId]);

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
    if (!socketRef.current?.connected) {
      const fallback = callbacks.current.onMoveFallback;
      if (fallback) return fallback(command).then(result => { if (result.ok) setError(null); else setError(result.error); return result; }).catch(() => {
        const result: RealtimeAck<WorldSnapshot> = { ok: false, error: { code: 'unavailable', message: 'REST movement fallback failed.' } };
        setError(result.error); return result;
      });
    }
    return request<WorldSnapshot>((socket, ack) => socket.emit('world:move', command, ack));
  }, [request]);
  return { status: enabled ? status : 'disabled', error, world, socket: socketRef.current, joinWorld, move };
}

export const realtimeInvalidationScopes: readonly RealtimeScope[] = ['lobby', 'adventure', 'encounter', 'battle'];
