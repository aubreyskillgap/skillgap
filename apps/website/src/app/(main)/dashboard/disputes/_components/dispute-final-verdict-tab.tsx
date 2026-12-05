"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { type DisputeDetail, useResolveDispute } from "@/hooks/api/queries/use-disputes";
import { toast } from "sonner";

interface DisputeFinalVerdictTabProps {
  disputeDetail: DisputeDetail;
  onResolved?: () => void;
}

export function DisputeFinalVerdictTab({
  disputeDetail,
  onResolved
}: DisputeFinalVerdictTabProps) {
  const [selectedWinnerId, setSelectedWinnerId] = React.useState<string | null>(null);
  const [selectedTeamId, setSelectedTeamId] = React.useState<string | null>(null);
  const [isConfirmed, setIsConfirmed] = React.useState(false);

  const { mutate: resolveDispute, isPending } = useResolveDispute();

  const contest = disputeDetail.contest;
  const isTeamBased = contest?.isTeamBased;
  const isGroup = contest?.isGroup;

  const handleResolve = () => {
    if (!selectedWinnerId) return;

    resolveDispute(
      { 
        id: disputeDetail.id, 
        winnerId: selectedWinnerId, 
        winnerTeamId: selectedTeamId || undefined 
      },
      {
        onSuccess: () => {
          toast.success("Dispute resolved successfully");
          onResolved?.();
        },
        onError: (error: any) => {
          toast.error(error?.response?.data?.message || "Failed to resolve dispute");
        }
      }
    );
  };

  const renderPlayerCard = (user: any, label?: string, teamId?: string) => {
    if (!user) return null;
    const isSelected = selectedWinnerId === user.id;
    const isWinner = disputeDetail.settled && disputeDetail.winnerId === user.id;

    const initials = user.firstname && user.lastname 
      ? `${user.firstname[0]}${user.lastname[0]}`.toUpperCase()
      : user.username?.[0]?.toUpperCase() || "U";

    return (
      <div 
        key={user.id}
        onClick={() => {
          if (disputeDetail.settled) return;
          setSelectedWinnerId(user.id);
          setSelectedTeamId(teamId || null);
        }}
        className={cn(
          "relative flex items-center gap-3 p-4 rounded-xl border transition-all duration-200",
          !disputeDetail.settled && "cursor-pointer hover:border-[#0066FF]/50",
          isSelected || isWinner
            ? isWinner
              ? "bg-[#FDF6E3] dark:bg-[#FDC602]/10 border-[#FDC602] ring-1 ring-[#FDC602]"
              : "bg-[#F0F7FF] dark:bg-[#0A1A2F] border-[#0066FF] ring-1 ring-[#0066FF]" 
            : "bg-white dark:bg-[#141517] border-[#EAECF0] dark:border-[#2D2F34]"
        )}
      >
        <Avatar className="h-10 w-10 border border-[#EAECF0] dark:border-[#2D2F34]">
          <AvatarImage src={user.image} />
          <AvatarFallback className="bg-[#F9FAFB] dark:bg-[#0D0E10] text-xs font-bold text-[#FDC602]">
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="flex flex-col flex-1 overflow-hidden">
          <span className="text-sm font-semibold text-alpha truncate">
            {user.firstname} {user.lastname}
          </span>
          <span className="text-xs text-beta truncate">
            @{user.username} {label ? `• ${label}` : ""}
          </span>
        </div>
        {(isSelected || isWinner) && (
          <div className={cn(
            "flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
            isWinner ? "bg-[#FDC602] text-black" : "bg-[#0066FF] text-white"
          )}>
            {isWinner ? "Winner" : <Check className="h-3 w-3" strokeWidth={3} />}
          </div>
        )}
      </div>
    );
  };

  const renderTeamCard = (team: any) => {
    const isSelected = selectedTeamId === team.id;
    const isWinner = disputeDetail.settled && disputeDetail.winnerTeamId === team.id;
    const captain = team.captain;
    
    return (
      <div 
        key={team.id}
        onClick={() => {
          if (disputeDetail.settled) return;
          setSelectedWinnerId(captain?.id || null);
          setSelectedTeamId(team.id);
        }}
        className={cn(
          "relative flex items-center gap-3 p-4 rounded-xl border transition-all duration-200",
          !disputeDetail.settled && "cursor-pointer hover:border-[#0066FF]/50",
          isSelected || isWinner
            ? isWinner
              ? "bg-[#FDF6E3] dark:bg-[#FDC602]/10 border-[#FDC602] ring-1 ring-[#FDC602]"
              : "bg-[#F0F7FF] dark:bg-[#0A1A2F] border-[#0066FF] ring-1 ring-[#0066FF]" 
            : "bg-white dark:bg-[#141517] border-[#EAECF0] dark:border-[#2D2F34]"
        )}
      >
        <Avatar className="h-10 w-10 border border-[#EAECF0] dark:border-[#2D2F34]">
          <AvatarImage src={captain?.image} />
          <AvatarFallback className="bg-[#F9FAFB] dark:bg-[#0D0E10] text-xs font-bold text-[#FDC602]">
            {team.teamName?.[0]?.toUpperCase() || "T"}
          </AvatarFallback>
        </Avatar>
        <div className="flex flex-col flex-1 overflow-hidden">
          <span className="text-sm font-semibold text-alpha truncate">
            {team.teamName}
          </span>
          <span className="text-xs text-beta truncate">
            Captain: @{captain?.username || "Unknown"}
          </span>
        </div>
        {(isSelected || isWinner) && (
          <div className={cn(
            "flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
            isWinner ? "bg-[#FDC602] text-black" : "bg-[#0066FF] text-white"
          )}>
            {isWinner ? "Winner" : <Check className="h-3 w-3" strokeWidth={3} />}
          </div>
        )}
      </div>
    );
  };

  const renderSelectionArea = () => {
    if (isTeamBased && contest?.teams?.length) {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {contest.teams.map(team => renderTeamCard(team))}
        </div>
      );
    }

    if (isGroup && contest?.participants?.length) {
      const acceptedParticipants = contest.participants.filter(p => p.status === 'accepted');
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {acceptedParticipants.map(participant => renderPlayerCard(participant.user))}
        </div>
      );
    }

    // Default 1v1
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {renderPlayerCard(disputeDetail.host, "Player1")}
        {renderPlayerCard(disputeDetail.opponent, "Player2")}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full animate-in fade-in duration-300">
      <div className="flex items-center justify-between mb-8">
        <h3 className="text-xl font-semibold text-alpha">Final verdict</h3>
        <span className="text-sm text-beta font-medium">{disputeDetail.date}</span>
      </div>

      <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
        <section className="mb-8">
          <h4 className="text-base font-semibold text-alpha mb-4">Players Involved</h4>
          {renderSelectionArea()}
        </section>

        <section className="mb-8 bg-white dark:bg-[#141517] p-6 rounded-2xl border border-[#EAECF0] dark:border-[#2D2F34]">
          <h4 className="text-base font-semibold text-alpha mb-4">Confirm decision</h4>
          <div className="flex items-start gap-3">
            <Checkbox 
              id="confirm-decision" 
              checked={isConfirmed}
              onCheckedChange={(checked) => setIsConfirmed(checked as boolean)}
              className="mt-1 border-[#EAECF0] dark:border-[#2D2F34] data-[state=checked]:bg-[#0066FF] data-[state=checked]:border-[#0066FF]"
            />
            <label 
              htmlFor="confirm-decision" 
              className="text-sm text-beta leading-relaxed cursor-pointer select-none"
            >
              Yes, I'm sure of this decision, I've checked all evidence and can confirm who the winner is. I acknowledge this decision is irreversible.
            </label>
          </div>
        </section>
      </div>

      <div className="pt-6 border-t border-[#EAECF0] dark:border-[#2D2F34] mt-auto">
        <Button 
          onClick={handleResolve}
          disabled={!selectedWinnerId || !isConfirmed || isPending}
          className="w-full h-12 bg-[#0066FF] hover:bg-[#0052CC] text-white font-semibold rounded-xl transition-all duration-200"
        >
          {isPending ? "Resolving..." : "Done"}
        </Button>
      </div>
    </div>
  );
}
