import { useState, useEffect } from 'react';
import { useSocketContext } from '../hooks/SocketProvider';
import { API } from '@/services/api';

export const usePresence = (userIds: string[]) => {
  const [onlineStatus, setOnlineStatus] = useState<Record<string, boolean>>({});
  const { notificationSocket } = useSocketContext();

  useEffect(() => {
    if (userIds.length === 0) return;

    // Initial fetch
    const fetchStatus = async () => {
      try {
        const query = userIds.map(id => `ids=${id}`).join('&');
        const status = await API.GET(`/users/presence?${query}`);
        setOnlineStatus(prev => ({ ...prev, ...status?.data }));
      } catch (error) {
        console.error('Failed to fetch presence status:', error);
      }
    };

    fetchStatus();

    if (!notificationSocket) return;

    // Subscribe to presence updates (room-based optimization)
    notificationSocket.emit('presence:subscribe');

    const handlePresenceUpdate = (data: { userId: string; status: 'online' | 'offline' }) => {
      if (userIds.includes(data.userId)) {
        setOnlineStatus(prev => ({
          ...prev,
          [data.userId]: data.status === 'online',
        }));
      }
    };

    // We use the global notification socket which broadcasts presence:update
    notificationSocket.on('presence:update', handlePresenceUpdate);

    return () => {
      notificationSocket.off('presence:update', handlePresenceUpdate);
    };
  }, [userIds.join(','), notificationSocket]);

  return onlineStatus;
};
