'use client';

import React, { createContext, useContext, ReactNode, useEffect } from 'react';
import { useSocket } from '@/hooks/use-socket';
import { Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-auth';
import { TokenStorage } from '@/lib/auth/token-storage';
import { queryKeys } from '@/hooks/api/keys';
import { toast } from 'sonner';

interface SocketContextType {
  notificationSocket: Socket | null;
  isNotificationConnected: boolean;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const SocketProvider = ({ children }: { children: ReactNode }) => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const token = TokenStorage.getAccessToken();
  
  const { socket: notificationSocket, isConnected: isNotificationConnected } = useSocket('notifications', token);

  useEffect(() => {
    if (!notificationSocket || !user) return;

    // Listen for global notification and balance updates
    notificationSocket.on('notification:new', (data) => {
      console.log('Web: New notification received:', data);
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications?.all || ['notifications'] });
    });

    notificationSocket.on('balance:update', (data) => {
      console.log('Web: Balance update received:', data);
      queryClient.invalidateQueries({ queryKey: queryKeys.auth?.currentUser || ['user'] });
    });

    notificationSocket.on('leaderboard:update', () => {
      console.log('Web: Leaderboard update received via socket');
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    });

    notificationSocket.on('permissions:changed', (data) => {
      console.log('Web: Permissions changed received:', data);
      queryClient.invalidateQueries({ queryKey: queryKeys.auth?.currentUser || ['user'] });
      toast.info('Access Updated', {
        description: 'Your permissions have been updated by an administrator.',
      });
    });

    return () => {
      notificationSocket.off('notification:new');
      notificationSocket.off('balance:update');
      notificationSocket.off('leaderboard:update');
      notificationSocket.off('permissions:changed');
    };
  }, [notificationSocket, queryClient, user]);

  return (
    <SocketContext.Provider value={{ notificationSocket, isNotificationConnected }}>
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
