import { useRef, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSocket } from './useSocket';
import { useContestVotes } from './api/queries/useContestVotes';
import { queryKeys } from './api/keys';
import { SessionStore } from '@/services/sessionStore';

export const useVoting = (contestId: string) => {
  const token = SessionStore.accessToken();
  const { socket } = useSocket('contests', token);
  const queryClient = useQueryClient();
  const { data: initialVotes, isLoading } = useContestVotes(contestId);
  const [voteState, setVoteState] = useState(initialVotes);

  useEffect(() => {
    if (initialVotes) {
      setVoteState(initialVotes);
    }
  }, [initialVotes]);

  useEffect(() => {
    if (!socket || !contestId) return;

    socket.emit('join', { contestId });

    const handleVoteCast = (data: { 
      contestId: string; 
      voterId: string; 
      selectedWinnerId: string;
      totalVotes: number;
      eligibleVoters: number;
      action: string;
    }) => {
      if (data.contestId === contestId) {
        // Invalidate queries to get fresh data from server
        queryClient.invalidateQueries({ queryKey: queryKeys.contests.votes(contestId) });
        queryClient.invalidateQueries({ queryKey: queryKeys.contests.detail(contestId) });
        
        // If action is settled, we might want to trigger a harder refresh or navigation
      }
    };

    socket.on('vote:cast', handleVoteCast);

    return () => {
      socket.off('vote:cast', handleVoteCast);
      socket.emit('leave', { contestId });
    };
  }, [socket, contestId, queryClient]);

  return {
    ...voteState,
    isLoading,
    votes: voteState?.votes || [],
  };
};
