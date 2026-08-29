import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSocket } from "@/hooks/use-socket";
import { TokenStorage } from "@/lib/auth/token-storage";
import { queryKeys } from "@/hooks/api/keys";
import { useAuth } from "@/hooks/use-auth";

export const useDisputeChat = (disputeId: string | undefined, enabled: boolean = true) => {
  const queryClient = useQueryClient();
  const token = TokenStorage.getAccessToken();
  const { user } = useAuth();
  
  const { socket, isConnected } = useSocket('disputes', token);
  const [typingUser, setTypingUser] = useState<{ userId: string; username: string; roles?: string[] } | null>(null);

  useEffect(() => {
    if (!socket || !disputeId || !enabled) return;

    // Join dispute room
    socket.emit('join', { disputeId });

    socket.on('dispute:message', (newMessage: any) => {
      queryClient.setQueryData(
        queryKeys.disputes.detail(disputeId),
        (oldData: any) => {
          if (!oldData) return { messages: [newMessage] };
          
          const messages = oldData.messages || [];
          
          // Deduplication: make sure we don't add the same message twice
           const alreadyExists = messages.some((m: any) => m.id === newMessage.id);
          if (alreadyExists) return oldData;
          
          return {
            ...oldData,
            messages: [...messages, newMessage]
          };
        }
      );
    });

    socket.on('dispute:userTyping', (data: { userId: string; username: string; roles?: string[] }) => {
      if (data.userId !== user?.id) {
        setTypingUser(data);
      }
    });

    socket.on('dispute:userStopTyping', (data: { userId: string }) => {
      if (typingUser?.userId === data.userId) {
        setTypingUser(null);
      }
    });

    socket.on('dispute:resolved', () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.disputes.detail(disputeId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.disputes.list() });
    });

    return () => {
      socket.emit('leave', { disputeId });
      socket.off('dispute:message');
      socket.off('dispute:userTyping');
      socket.off('dispute:userStopTyping');
      socket.off('dispute:resolved');
    };
  }, [socket, disputeId, queryClient, typingUser, user?.id, enabled]);

  const sendTyping = (isTyping: boolean) => {
    if (socket && disputeId) {
      socket.emit(isTyping ? 'dispute:typing' : 'dispute:stopTyping', { disputeId });
    }
  };

  return {
    isConnected,
    typingUser,
    sendTyping,
  };
};
