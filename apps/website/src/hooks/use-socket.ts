'use client';

import { useRef, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { TokenStorage } from '@/lib/auth/token-storage';

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace('/api/v1', '')?.replace(/\/$/, '') || 'https://api.skillgap.co';

export const useSocket = (namespace: string, token: string | null) => {
  const socket = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!token) {
        setIsConnected(false);
        return;
    }

    // Create socket instance
    socket.current = io(`${BASE_URL}/${namespace}`, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      autoConnect: true,
    });

    // Connection events
    socket.current.on('connect', () => {
      setIsConnected(true);
      console.log(`Web: Connected to /${namespace} socket`);
    });

    socket.current.on('disconnect', () => {
      setIsConnected(false);
      console.log(`Web: Disconnected from /${namespace} socket`);
    });

    socket.current.on('connect_error', (error) => {
      console.error(`Web: Connection error for /${namespace}:`, error.message);
      
      if (error.message === 'Unauthorized access') {
        const freshToken = TokenStorage.getAccessToken();
        if (socket.current && freshToken !== token) {
          socket.current.auth = { token: freshToken };
          socket.current.connect();
        }
      }
    });

    return () => {
      socket.current?.disconnect();
    };
  }, [namespace, token]);

  return { socket: socket.current, isConnected };
};
