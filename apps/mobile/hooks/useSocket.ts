import { useRef, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { AppState, AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { SessionStore } from '@/services/sessionStore';

const BASE_API_URL = process.env.EXPO_PUBLIC_BASE_API_URL || '';
const BASE_URL = BASE_API_URL.replace('/api/v1', '');

export const useSocket = (namespace: string, token: string | null) => {
  const socket = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const appState = useRef(AppState.currentState);

  useEffect(() => {
    // Create socket instance
    socket.current = io(`${BASE_URL}/${namespace}`, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30000,
      autoConnect: !!token, // Only auto-connect if we have a token
    });

    if (token) {
      socket.current.connect();
    }

    // Connection events
    socket.current.on('connect', () => {
      setIsConnected(true);
      console.log(`Connected to /${namespace} socket`);
    });

    socket.current.on('disconnect', () => {
      setIsConnected(false);
      console.log(`Disconnected from /${namespace} socket`);
    });

    socket.current.on('connect_error', (error) => {
      console.error(`Connection error for /${namespace}:`, error.message);
      
      // If unauthorized, we might need a fresh token
      if (error.message === 'Unauthorized access') {
        const freshToken = SessionStore.accessToken();
        if (socket.current && freshToken !== token) {
          socket.current.auth = { token: freshToken };
          socket.current.connect();
        }
      }
    });

    // Handle AppState changes
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (
        appState.current.match(/inactive|background/) &&
        nextAppState === 'active'
      ) {
        if (token) {
          console.log('App has come to the foreground, connecting socket...');
          socket.current?.connect();
        }
      } else if (nextAppState.match(/inactive|background/)) {
        console.log('App went to background, disconnecting socket...');
        socket.current?.disconnect();
      }
      appState.current = nextAppState;
    };

    const appStateSubscription = AppState.addEventListener('change', handleAppStateChange);

    // Handle Network changes
    const unsubscribeNetInfo = NetInfo.addEventListener(state => {
      if (state.isConnected && !socket.current?.connected && token) {
        console.log('Network restored, connecting socket...');
        socket.current?.connect();
      }
    });

    return () => {
      appStateSubscription.remove();
      unsubscribeNetInfo();
      socket.current?.disconnect();
    };
  }, [namespace, token]);

  return { socket: socket.current, isConnected };
};
