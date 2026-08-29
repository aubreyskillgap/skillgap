import { useMutation, useQueryClient, InfiniteData } from "@tanstack/react-query";
import { useAuthenticatedInfiniteQuery } from "../useAuthenticatedQuery";
import { Contest, IContestChatMessage } from "@/services/contest";
import { queryKeys } from "../keys";
import { useSocket } from "../../useSocket";
import { SessionStore } from "@/services/sessionStore";
import { useSessionStore } from "@/services/user";
import { useEffect, useState } from "react";

export const useContestChat = (
  contestId: string, 
  enabled: boolean = true,
  isChatVisible: boolean = false
) => {
  const queryClient = useQueryClient();
  const token = SessionStore.accessToken();
  const user = useSessionStore((state) => state.user);
  const { socket, isConnected } = useSocket('contests', token);
  const [typingUser, setTypingUser] = useState<{ userId: string; username: string; roles?: string[] } | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  const chatQuery = useAuthenticatedInfiniteQuery({
    queryKey: queryKeys.contests.chat(contestId),
    queryFn: ({ pageParam }) => Contest.getChatHistory(contestId, pageParam as number),
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.length === 20 ? allPages.length + 1 : undefined;
    },
    initialPageParam: 1,
    enabled: !!contestId && enabled,
  });

  // Reset unread count when chat becomes visible
  useEffect(() => {
    if (isChatVisible) {
      setUnreadCount(0);
    }
  }, [isChatVisible]);

  useEffect(() => {
    if (!socket || !contestId) return;

    socket.emit('join', { contestId });

    socket.on('chat:message', (newMessage: IContestChatMessage) => {
      // Unread count logic
      if (!isChatVisible && newMessage.userId !== user?.id) {
        setUnreadCount(prev => prev + 1);
      }

      const existingData = queryClient.getQueryData<InfiniteData<IContestChatMessage[]>>(queryKeys.contests.chat(contestId));
      const alreadyExists = existingData?.pages.flat().some(m => m.id === newMessage.id);
      
      if (!alreadyExists) {
        queryClient.setQueryData(
          queryKeys.contests.chat(contestId),
          (oldData: InfiniteData<IContestChatMessage[]> | undefined) => {
            if (!oldData) return { pages: [[newMessage]], pageParams: [1] };
            const newPages = [...oldData.pages];
            newPages[0] = [newMessage, ...newPages[0]];
            return { ...oldData, pages: newPages };
          }
        );
      }
    });

    socket.on('chat:system', (sysMessage: { message: string }) => {
      // Also potentially count system messages as unread if desired,
      // but usually we focus on user messages.
      if (!isChatVisible) {
        setUnreadCount(prev => prev + 1);
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.contests.chat(contestId) });
    });

    socket.on('chat:userTyping', (data: { userId: string; username: string; roles?: string[] }) => {
      if (data.userId !== user?.id) {
        setTypingUser(data);
      }
    });

    socket.on('chat:userStopTyping', (data: { userId: string }) => {
      if (typingUser?.userId === data.userId) {
        setTypingUser(null);
      }
    });

    return () => {
      socket.emit('leave', { contestId });
      socket.off('chat:message');
      socket.off('chat:system');
      socket.off('chat:userTyping');
      socket.off('chat:userStopTyping');
    };
  }, [socket, contestId, queryClient, typingUser, isChatVisible, user?.id]);

  const sendTyping = (isTyping: boolean) => {
    if (socket) {
      socket.emit(isTyping ? 'chat:typing' : 'chat:stopTyping', { contestId });
    }
  };

  const resetUnreadCount = () => setUnreadCount(0);

  const sendMessageMutation = useMutation({
    mutationFn: (payload: { message?: string; attachments?: any[]; replyToId?: string }) =>
      Contest.sendChatMessage(contestId, payload),
    onSuccess: (newMessage) => {
      queryClient.setQueryData(
        queryKeys.contests.chat(contestId),
        (oldData: InfiniteData<IContestChatMessage[]> | undefined) => {
          if (!oldData) return { pages: [[newMessage]], pageParams: [1] };
          
          // Check if already added by socket
          const alreadyExists = oldData.pages.flat().some(m => m.id === newMessage.id);
          if (alreadyExists) return oldData;

          const newPages = [...oldData.pages];
          newPages[0] = [newMessage, ...newPages[0]];
          return { ...oldData, pages: newPages };
        }
      );
    },
  });

  const history = chatQuery.data?.pages.flat() || [];

  return {
    history,
    isLoading: chatQuery.isLoading,
    isFetchingNextPage: chatQuery.isFetchingNextPage,
    hasNextPage: chatQuery.hasNextPage,
    fetchNextPage: chatQuery.fetchNextPage,
    isError: chatQuery.isError,
    isSending: sendMessageMutation.isPending,
    sendMessage: sendMessageMutation.mutateAsync,
    refetch: chatQuery.refetch,
    isConnected,
    typingUser,
    sendTyping,
    unreadCount,
    resetUnreadCount,
  };
};
