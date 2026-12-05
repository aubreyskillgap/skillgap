"use client";

import * as React from "react";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription 
} from "@/components/ui/dialog";
import { HiOutlineExclamationTriangle } from "react-icons/hi2";
import { ChevronRight, Check } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import type { disputeSchema } from "./disputes-schema";
import type { z } from "zod";
import { useDispute } from "@/hooks/api/queries/use-disputes";
import { useDisputeChat } from "@/hooks/use-dispute-chat";
import { DisputeEvidenceTab } from "./dispute-evidence-tab";
import { DisputeFinalVerdictTab } from "./dispute-final-verdict-tab";

interface DisputeDetailsDialogProps {
  dispute: z.infer<typeof disputeSchema> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DisputeDetailsDialog({
  dispute,
  open,
  onOpenChange,
}: DisputeDetailsDialogProps) {
  const [activeTab, setActiveTab] = React.useState("contest-details");

  // Always call hooks at the top level
  const disputeId = dispute?.id;
  const { data: disputeDetail, isLoading: isLoadingDetail } = useDispute(disputeId || "");
  const chatState = useDisputeChat(disputeId, open && !!disputeId);

  React.useEffect(() => {
    if (open) {
      setActiveTab("contest-details");
    }
  }, [open]);

  if (!dispute) return null;

  const menuItems = [
    { id: "contest-details", label: "Contest Details" },
    { id: "evidence", label: "Evidence" },
    { id: "final-verdict", label: "Final Verdict" },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-6xl p-0 overflow-hidden border-none bg-[#F9FAFB] dark:bg-[#0D0E10] max-h-[90vh] flex flex-col">
        <div className="flex-1 p-8 pb-4">
          <DialogHeader className="mb-6">
            <div className="flex items-center gap-3">
              <DialogTitle className="text-2xl font-semibold text-alpha">Dispute details</DialogTitle>
              {dispute.settled && (
                <div className="px-2.5 py-0.5 rounded-full bg-[#ECFDF3] border border-[#ABEFC6] text-[#067647] text-xs font-bold uppercase tracking-wide">
                  Resolved
                </div>
              )}
            </div>
            <DialogDescription className="text-beta text-base">
              Carefully go through the Insight into user disagreements and resolution Status
            </DialogDescription>
          </DialogHeader>

          {/* Alert / Resolution Banner */}
          {dispute.settled ? (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-[#ECFDF3] dark:bg-[#067647]/10 border border-[#ABEFC6] dark:border-[#067647]/30 mb-8 animate-in fade-in slide-in-from-top-2 duration-500">
              <div className="h-10 w-10 rounded-full bg-[#067647] flex items-center justify-center shrink-0">
                <Check className="h-6 w-6 text-white" />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-[#067647] dark:text-[#ABEFC6]">Dispute Resolved</span>
                <p className="text-xs text-[#067647]/80 dark:text-[#ABEFC6]/80">
                  This dispute has been officially resolved and the contest winnings have been distributed to the verified winner.
                  {disputeDetail?.contest?.winnerId && (
                    <span className="font-semibold block mt-1">
                      Winner: {disputeDetail.contest?.winnerTeamId ? "Team Winner" : `@${disputeDetail.contest?.winner?.username || "Resolved Player"}`}
                    </span>
                  )}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 p-3 rounded-lg bg-red-50 dark:bg-red-600/20 border border-red-100 dark:border-red-600/30 mb-8">
              <HiOutlineExclamationTriangle className="text-lg text-alpha dark:text-red-500 mt-0.5" />
              <div className="flex flex-col gap-1">
                <span className="text-sm font-bold text-alpha dark:text-[#F9FAFB]">Attention:</span>
                <p className="text-xs text-[#313335] dark:text-[#94A3B8]">
                  Dispute Details contain sensitive information. Handle with confidentiality and ensure fair resolution practices are followed at all times
                </p>
              </div>
            </div>
          )}

          <div className="flex gap-8 min-h-[500px]">
            {/* Sidebar Menu */}
            <div className="w-[240px] flex flex-col gap-2">
              {menuItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={cn(
                    "flex items-center justify-between w-full p-4 rounded-md transition-all h-[56px]",
                    activeTab === item.id 
                      ? "bg-white dark:bg-[#1D1F23] shadow-sm text-alpha" 
                      : "text-beta hover:bg-gray-100 dark:hover:bg-[#1D1F23]/50"
                  )}
                >
                  <span className="text-alpha text-sm">{item.label}</span>
                  {activeTab === item.id && <ChevronRight className="h-5 w-5" />}
                </button>
              ))}
            </div>

            {/* Main Content Area */}
            <div className="flex-1 bg-white dark:bg-[#1D1F23] rounded-2xl shadow-sm border border-[#EAECF0] dark:border-[#2D2F34] p-8">
              {activeTab === "contest-details" && (
                <div className="flex flex-col h-full">
                  <div className="flex justify-between items-center mb-8">
                    <h4 className="text-xl text-alpha">Contest Details</h4>
                    <span className="text-beta text-sm">{dispute.date}</span>
                  </div>

                  <div className="flex flex-col gap-6 max-h-[400px] overflow-y-auto custom-scrollbar">
                    <DetailRow label="Total Stake" value={dispute.stake.toLocaleString()} />
                    <DetailRow label="Contest Mode" value="Online" />
                    <DetailRow 
                      label="Dispute status" 
                      value={dispute.settled ? "Resolved" : dispute.status}
                      className={dispute.settled ? "text-[#027A48] dark:text-[#6CE9A6]" : undefined} 
                    />
                    <DetailRow label="Contest Name" value={dispute.category} />
                    {dispute?.contest?.description && (
                      <DetailRow 
                        label="Contest Description" 
                        value={dispute.contest.description} 
                      />
                    )}
                    <div className="flex items-start justify-between py-1 pt-4">
                      <span className="text-beta text-sm min-w-[180px]">Players Involved</span>
                      <div className="flex-1 flex flex-wrap items-center gap-6">
                        {(dispute.contestParticipants && dispute.contestParticipants.length > 0) ? (
                          dispute.contestParticipants.map((cp, i) => (
                            <React.Fragment key={cp.id}>
                               <PlayerCard 
                                 name={`${cp.user.firstname} ${cp.user.lastname}`} 
                                 handle={`@${cp.user.username}`} 
                                 image={cp.user.image || ""}
                                 isWinner={dispute.settled && dispute.winnerId === cp.userId}
                               />
                               {i === 0 && dispute.contestParticipants!.length > 1 && (
                                 <span className="text-beta font-semibold text-sm">VS</span>
                               )}
                            </React.Fragment>
                          ))
                        ) : (
                          <>
                             {dispute.host && (
                               <PlayerCard 
                                 name={`${dispute.host.firstname} ${dispute.host.lastname}`} 
                                 handle={`@${dispute.host.username}`} 
                                 image=""
                                 isWinner={dispute.settled && dispute.winnerId === dispute.host.id}
                               />
                             )}
                             <span className="text-beta font-semibold text-sm">VS</span>
                             {dispute.opponent && (
                               <PlayerCard 
                                 name={`${dispute.opponent.firstname} ${dispute.opponent.lastname}`} 
                                 handle={`@${dispute.opponent.username}`} 
                                 image=""
                                 isWinner={dispute.settled && dispute.winnerId === dispute.opponent.id}
                               />
                             )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {activeTab === "evidence" && (
                <DisputeEvidenceTab 
                  disputeId={dispute.id}
                  disputeDetail={disputeDetail}
                  isLoading={isLoadingDetail}
                  chatState={chatState}
                />
              )}
              {activeTab === "final-verdict" && disputeDetail && (
                <DisputeFinalVerdictTab 
                  disputeDetail={disputeDetail} 
                  onResolved={() => onOpenChange(false)} 
                />
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DetailRow({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex items-start justify-between py-1 border-b border-[#F2F4F7] dark:border-[#2D2F34] last:border-0 pb-4">
      <span className="text-beta text-sm min-w-[180px]">{label}</span>
      <span className={cn("flex-1 text-alpha text-sm font-semibold", className)}>{value}</span>
    </div>
  );
}

function PlayerCard({ 
  name, 
  handle, 
  image, 
  isWinner 
}: { 
  name: string; 
  handle: string; 
  image?: string;
  isWinner?: boolean;
}) {
  const initials = name.split(' ').map(n => n[0]).join('').toUpperCase();
  return (
    <div className={cn(
      "flex items-center gap-3 p-2 rounded-lg transition-all",
      isWinner && "bg-[#FDF6E3] dark:bg-[#FDC602]/10 ring-1 ring-[#FDC602]"
    )}>
      <div className="relative">
        <Avatar className={cn(
          "h-10 w-10 border",
          isWinner ? "border-[#FDC602]" : "border-[#EAECF0] dark:border-[#2D2F34]"
        )}>
          <AvatarImage src={image} />
          <AvatarFallback className="bg-[#F9FAFB] dark:bg-[#0D0E10] text-xs font-bold text-[#FDC602]">
            {initials || "U"}
          </AvatarFallback>
        </Avatar>
        {isWinner && (
          <div className="absolute -top-1 -right-1 bg-[#FDC602] rounded-full p-0.5 shadow-sm">
            <Check className="h-3 w-3 text-black" strokeWidth={4} />
          </div>
        )}
      </div>
      <div className="flex flex-col">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-alpha">{name}</span>
          {isWinner && (
            <span className="text-[10px] font-bold text-black bg-[#FDC602] px-1.5 py-0.5 rounded uppercase tracking-tighter">
              Winner
            </span>
          )}
        </div>
        <span className="text-xs text-beta">{handle}</span>
      </div>
    </div>
  );
}
