import { useInfiniteQuery, useMutation, useQueryClient, InfiniteData } from "@tanstack/react-query";
import { Contest, IDisputeMessage } from "@/services/contest";
import { queryKeys } from "./api/keys";
import { useSocket } from "./useSocket";
import { SessionStore } from "@/services/sessionStore";
import { useSessionStore } from "@/services/user";
import { useEffect, useState } from "react";

export const useDisputeChat = (contestId: string | undefined, enabled: boolean = true) => {
  const queryClient = useQueryClient();
  const token = SessionStore.accessToken();
  const user = useSessionStore((state) => state.user);
  const { socket, isConnected } = useSocket('disputes', token);
  const [typingUser, setTypingUser] = useState<{ userId: string; username: string; roles?: string[] } | null>(null);

  const disputeQuery = useInfiniteQuery({
    queryKey: queryKeys.contests.dispute(contestId || ""),
    queryFn: () => Contest.getDisputeHistory(contestId || ""),
    enabled: !!contestId && enabled,
    initialPageParam: 1,
    getNextPageParam: () => undefined,
  });

  const realDisputeId = disputeQuery.data?.pages[0]?.id;

  useEffect(() => {
    if (!socket || !realDisputeId) return;

    socket.emit('join', { disputeId: realDisputeId });

    socket.on('dispute:message', (newMessage: IDisputeMessage) => {
      queryClient.setQueryData(
        queryKeys.contests.dispute(contestId || ""),
        (oldData: any) => {
          if (!oldData || !oldData.pages || oldData.pages.length === 0) return oldData;
          
          const pages = [...oldData.pages];
          const dispute = { ...pages[0] };
          const messages = dispute.messages || [];
          
          const alreadyExists = messages.some((m: any) => m.id === newMessage.id);
          if (alreadyExists) return oldData;
          
          dispute.messages = [...messages, newMessage];
          pages[0] = dispute;
          
          return {
            ...oldData,
            pages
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
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.dispute(contestId || "") });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(contestId || "") });
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.myContests });
    });

    return () => {
      socket.emit('leave', { disputeId: realDisputeId });
      socket.off('dispute:message');
      socket.off('dispute:userTyping');
      socket.off('dispute:userStopTyping');
      socket.off('dispute:resolved');
    };
  }, [socket, realDisputeId, contestId, queryClient, typingUser, user?.id]);

  const sendTyping = (isTyping: boolean) => {
    if (socket && realDisputeId) {
      socket.emit(isTyping ? 'dispute:typing' : 'dispute:stopTyping', { disputeId: realDisputeId });
    }
  };

  const history = disputeQuery.data?.pages[0]?.messages || [];

  const sendMessageMutation = useMutation({
    mutationFn: (payload: { message?: string, evidence?: any[] }) => {
      if (!realDisputeId) throw new Error("Dispute ID not found");
      return Contest.sendDisputeMessage(realDisputeId, payload);
    },
    onError: (error: any) => {
      console.error("Failed to send dispute message:", error);
    },
    onSuccess: (newMessage) => {
      if (!newMessage) return;
      queryClient.setQueryData(
        queryKeys.contests.dispute(contestId || ""),
        (oldData: any) => {
          if (!oldData || !oldData.pages || oldData.pages.length === 0) return oldData;
          
          const pages = [...oldData.pages];
          const dispute = { ...pages[0] };
          const messages = dispute.messages || [];
          
          const alreadyExists = messages.some((m: any) => m.id === newMessage.id);
          if (alreadyExists) return oldData;
          
          dispute.messages = [...messages, newMessage];
          pages[0] = dispute;
          
          return {
            ...oldData,
            pages
          };
        }
      );
    }
  });

  return {
    history,
    isLoading: disputeQuery.isLoading || sendMessageMutation.isPending,
    isSending: sendMessageMutation.isPending,
    sendMessage: sendMessageMutation.mutateAsync,
    isConnected,
    typingUser,
    sendTyping,
    refetch: disputeQuery.refetch,
    disputeId: realDisputeId,
  };
};
