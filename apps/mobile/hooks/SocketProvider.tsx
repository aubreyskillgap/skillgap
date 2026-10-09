import React, { createContext, useContext, ReactNode, useEffect } from 'react';
import { useSocket } from './useSocket';
import { useHeartbeat } from './useHeartbeat';
import { Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { useSessionStore } from '@/services/user';
import { SessionStore } from '@/services/sessionStore';

import { ToastBox } from '@/services/toast';

interface SocketContextType {
  notificationSocket: Socket | null;
  isNotificationConnected: boolean;
  disconnectSocket: () => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

// Global export for non-React contexts (like SessionStore)
export let disconnectSocket: () => void = () => {
  console.warn('disconnectSocket called before SocketProvider was initialized');
};

export const SocketProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();
  const user = useSessionStore((state) => state.user);
  const token = SessionStore.accessToken();
  
  const { socket: notificationSocket, isConnected: isNotificationConnected } = useSocket('notifications', token);

  // Global 60s presence heartbeat over the provider's own socket instance. The
  // socket is passed as an argument because a component cannot consume the
  // context it provides.
  useHeartbeat(notificationSocket);

  const handleDisconnect = () => {
    console.log('Manually disconnecting global notification socket...');
    notificationSocket?.disconnect();
  };

  useEffect(() => {
    disconnectSocket = handleDisconnect;
  }, [notificationSocket]);

  useEffect(() => {
    if (!notificationSocket || !user) return;

    // Listen for global notification and balance updates
    notificationSocket.on('notification:new', (data) => {
      console.log('New notification received via socket:', data);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });

      // Chat arrivals are surfaced by the app-level ChatProvider banner; skip
      // the generic info toast so a chat message is not double-notified (OQ-4).
      if (data?.type === 'chat') return;

      // Show toast notification
      if (data?.header && data?.info) {
        ToastBox('info', data.info, data.header);
      } else {
        ToastBox('info', 'You have a new notification', 'New Notification');
      }
    });

    notificationSocket.on('balance:update', (data) => {
      console.log('Balance update received via socket:', data);
      // We'd update the user session store or invalidate balance queries here
      queryClient.invalidateQueries({ queryKey: ['user', 'balance'] });
    });

    return () => {
      notificationSocket.off('notification:new');
      notificationSocket.off('balance:update');
    };
  }, [notificationSocket, queryClient, user]);

  return (
    <SocketContext.Provider value={{ notificationSocket, isNotificationConnected, disconnectSocket: handleDisconnect }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocketContext = () => {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocketContext must be used within a SocketProvider');
  }
  return context;
};
