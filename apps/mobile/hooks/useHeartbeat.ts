import { useEffect } from 'react';
import { AppState } from 'react-native';
import { Socket } from 'socket.io-client';

const HEARTBEAT_MS = 60_000; // D-09: 60s client beat against the 180s server lease

/**
 * Emits `presence:heartbeat` every 60s over the authenticated notifications
 * socket while the app is active and the socket is connected. Identity comes
 * from the socket JWT — no payload is sent.
 *
 * Takes the socket as an ARGUMENT and must NOT call `useSocketContext()`:
 * `SocketProvider` is the component that renders `SocketContext.Provider`, and
 * React context is read from ancestors, so calling the context hook inside the
 * provider would return the default `undefined` and throw on every mount.
 *
 * A build WITHOUT this hook (already-shipped clients) stays online via connect
 * and is never TTL-demoted server-side.
 */
export const useHeartbeat = (socket: Socket | null) => {
  useEffect(() => {
    if (!socket) return;

    const beat = () => {
      if (AppState.currentState === 'active' && socket.connected) {
        socket.emit('presence:heartbeat');
      }
    };

    beat();
    const id = setInterval(beat, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [socket]);
};
