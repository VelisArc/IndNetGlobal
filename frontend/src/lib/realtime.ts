'use client';

import { io, Socket } from 'socket.io-client';
import { logger } from './logger';

/**
 * Realtime client for the backend Socket.IO gateway (`/ws` namespace).
 *
 * The gateway authenticates with the same access token used by the REST API
 * (handshake.auth.token) and validates it against the active session, so a
 * revoked login cannot keep a live socket. When no socket is available the
 * app transparently falls back to its existing HTTP polling — every consumer
 * below treats realtime as an accelerator, never as a requirement.
 */

export const REALTIME_NOTIFICATION_EVENT = 'indnet:realtime-notification';
export const REALTIME_CONNECTION_EVENT = 'indnet:realtime-connection';

let socket: Socket | null = null;
const TOKEN_REFRESH_EVENT = 'indnet-token-refreshed';

function reauthenticateRealtime() {
  if (socket && window.localStorage.getItem('access_token')) {
    socket.disconnect().connect();
  }
}
function onStorage(event: StorageEvent) {
  if (event.key !== 'access_token') return;
  if (event.newValue) reauthenticateRealtime();
  else disconnectRealtime();
}

function apiOrigin(): string {
  const raw =
    (process.env.NEXT_PUBLIC_API_URL ||
      process.env.NEXT_PUBLIC_API_BASE_URL ||
      (process.env.NODE_ENV === 'production'
        ? 'https://api.indnet.in/api/v1'
        : 'http://localhost:3001/api/v1'))
      .trim()
      .replace(/\/+$/, '');
  // Controllers live under /api/v1; the socket server shares the host origin.
  return raw.replace(/\/api\/v\d+$/i, '');
}

export function connectRealtime(): Socket | null {
  if (typeof window === 'undefined') return null;
  const token = window.localStorage.getItem('access_token');
  if (!token) return null;
  if (socket) return socket;

  try {
    socket = io(`${apiOrigin()}/ws`, {
      // A callback (not a static object) so every (re)connection hands the
      // gateway the *current* access token — tokens rotate every 15 minutes.
      auth: (cb: (auth: { token: string }) => void) =>
        cb({ token: window.localStorage.getItem('access_token') || '' }),
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 30000,
    });

    socket.on('connect_error', (error: Error) => {
      // Auth failures will never recover by retrying; keep polling instead of
      // hammering the gateway every couple of seconds.
      if (/authentication|invalid|revoked/i.test(error.message)) {
        logger.warn(`Realtime auth failed; falling back to polling: ${error.message}`);
        socket?.disconnect();
      }
    });

    // Fan out server pushes to in-app listeners via a DOM event so components
    // (notification badge, chat, ...) do not need to share a provider tree.
    socket.on('notification:new', (notification: unknown) => {
      window.dispatchEvent(
        new CustomEvent(REALTIME_NOTIFICATION_EVENT, { detail: notification }),
      );
    });

    // Ecosystem partnerships can change without the user acting (a partner
    // accepts, an admin moderates, or the other side disconnects). Refresh
    // views that cache the connection list.
    socket.on('connection:update', (payload: unknown) => {
      window.dispatchEvent(
        new CustomEvent(REALTIME_CONNECTION_EVENT, { detail: payload }),
      );
    });
    window.addEventListener(TOKEN_REFRESH_EVENT, reauthenticateRealtime);
    window.addEventListener('storage', onStorage);
  } catch (error) {
    logger.warn('Realtime connection setup failed; polling remains active', error);
    socket = null;
  }

  return socket;
}

export function getRealtimeSocket(): Socket | null {
  return socket ?? connectRealtime();
}

export function disconnectRealtime(): void {
  if (typeof window !== 'undefined') {
    window.removeEventListener(TOKEN_REFRESH_EVENT, reauthenticateRealtime);
    window.removeEventListener('storage', onStorage);
  }
  if (socket) {
    socket.removeAllListeners();
    socket.close();
    socket = null;
  }
}
