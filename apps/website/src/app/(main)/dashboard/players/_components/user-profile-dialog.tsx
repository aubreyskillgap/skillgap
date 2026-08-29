"use client";

import * as React from "react";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
} from "@/components/ui/dialog";
import { X, ArrowUpRight, ArrowDownLeft, Loader2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import Image from "next/image";
import type { playerSchema } from "./players-schema";
import type { z } from "zod";
import { 
  AlertDialog, 
  AlertDialogAction, 
  AlertDialogCancel, 
  AlertDialogContent, 
  AlertDialogDescription, 
  AlertDialogFooter, 
  AlertDialogHeader, 
  AlertDialogTitle, 
  AlertDialogTrigger 
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { usePlayer, useUpdatePlayerStatus } from "@/hooks/api/queries/use-players";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface UserProfileDialogProps {
  player: z.infer<typeof playerSchema> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialIntent?: string | null;
}

export function UserProfileDialog({
  player: initialPlayer,
  open,
  onOpenChange,
  initialIntent,
}: UserProfileDialogProps) {
  const [reason, setReason] = React.useState("");
  const [isAlertOpen, setIsAlertOpen] = React.useState(false);
  const { mutate: updateStatus, isPending: isUpdating } = useUpdatePlayerStatus();
  
  const { data: player, isLoading } = usePlayer(open ? initialPlayer?.id || null : null);

  React.useEffect(() => {
    if (open && initialIntent === "toggle_block") {
      setIsAlertOpen(true);
    }
  }, [open, initialIntent]);

  const activePlayer = player?.data || initialPlayer;

  if (!activePlayer && isLoading) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-2xl p-0 overflow-hidden border-none bg-white dark:bg-[#0D0E10] rounded-md">
           <div className="flex items-center justify-center p-20">
             <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
           </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (!activePlayer) return null;

  const isBlocked = activePlayer.status === "blocked";

  const handleToggleBlock = () => {
    const newStatus = isBlocked ? "active" : "blocked";
    updateStatus(
      { id: activePlayer.id, status: newStatus, reason: isBlocked ? undefined : reason },
      {
        onSuccess: () => {
          toast.success(`User ${isBlocked ? "unblocked" : "blocked"} successfully`);
          setIsAlertOpen(false);
          setReason("");
        },
        onError: (error: any) => {
          toast.error(error?.response?.data?.message || `Failed to ${isBlocked ? "unblock" : "block"} user`);
        }
      }
    );
  };

  const stats = [
    { label: "Total games", value: activePlayer.totalGames.toLocaleString() },
    { label: "Total Dispute", value: activePlayer.totalDispute },
    { label: "Total wins", value: activePlayer.winnings },
    { label: "Total Loss", value: activePlayer.losses },
    { label: "Total Earnings", value: activePlayer.totalEarnings },
  ];

  const transactions = activePlayer.transactions || [];

  const getTransactionHeader = (tx: any) => {
    const action = tx.metadata?.action;
    const isOutflow = tx.senderId === activePlayer.id;
    const isTransfer = tx.type === "transfer";

    if (tx.type === "withdrawal") return tx.metadata?.bankName || "Withdrawal";
    if (tx.type === "deposit") return "Deposit";
    if (action === "STARTED_CONTEST") return "Started a Contest";
    if (action === "JOINED_CONTEST") return "Joined a Contest";
    if (action === "WON_CONTEST") return "Won a Contest";
    if (action === "CANCELLED_CONTEST") return "Contest Cancelled";
    if (tx.type === "escrow_hold") return "Contest Entry";
    if (tx.type === "escrow_refund") return "Contest Refund";
    if (tx.type === "settlement") return "Contest Payout";
    
    if (isTransfer) {
      if (isOutflow) {
        const recipientName = tx.receiver?.username || tx.receiver?.firstname || "User";
        return `Transfer to @${recipientName}`;
      } else {
        const senderName = tx.sender?.username || tx.sender?.firstname || "User";
        return `Transfer from @${senderName}`;
      }
    }
    
    return tx.type.charAt(0).toUpperCase() + tx.type.slice(1);
  };

  const getTransactionIcon = (tx: any) => {
    const action = tx.metadata?.action;
    const isOutflow = 
      tx.type === "withdrawal" || 
      tx.type === "escrow_hold" || 
      action === "STARTED_CONTEST" || 
      action === "JOINED_CONTEST" || 
      (tx.type === "transfer" && tx.senderId === activePlayer.id);

    if (isOutflow) {
      return {
        icon: <ArrowUpRight className="h-4 w-4 text-[#F04438]" />,
        iconBg: "bg-red-50 dark:bg-red-500/20"
      };
    }
    return {
      icon: <ArrowDownLeft className="h-4 w-4 text-[#12B76A]" />,
      iconBg: "bg-green-50 dark:bg-green-500/20"
    };
  };

  const formatTxTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    
    const timeStr = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    if (isToday) return `Today, ${timeStr}`;
    
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + `, ${timeStr}`;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl p-0 overflow-hidden border-none bg-white dark:bg-[#0D0E10] rounded-md">
        <div className="p-8">
          <DialogHeader className="flex flex-row items-center justify-between space-y-0 mb-6 font-primary">
            <DialogTitle className="text-2xl font-semibold text-alpha">User Profile</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col items-center mb-8">
            <div className="relative mb-4">
              <Avatar className="h-24 w-24 border-4 border-blue-50 dark:border-blue-900/20">
                <AvatarImage src={activePlayer.avatar || ""} />
                <AvatarFallback className="bg-[#F9FAFB] dark:bg-[#1D1F23] text-2xl font-bold text-[#FDC602]">
                  {activePlayer.name.split(" ").map((n: string) => n[0]).join("")}
                </AvatarFallback>
              </Avatar>
            </div>
            <div className="flex items-center gap-2 mb-1">
              <h3 className="text-base text-alpha">{activePlayer.name}</h3>
              <div className="relative h-4 w-6 overflow-hidden rounded-xs">
                <Image 
                  src={`https://flagcdn.com/w20/${activePlayer.country.toLowerCase() === "nigeria" ? "ng" : "us"}.png`}
                  alt={activePlayer.country}
                  fill
                  className="object-cover"
                />
              </div>
            </div>
            <p className="text-beta text-sm">@{activePlayer.username}</p>
          </div>

          <div className="max-h-[50dvh] overflow-y-auto">
            {/* Block Reason Display */}
            {isBlocked && activePlayer.statusReason && (
              <div className="mb-8 p-4 bg-red-50/50 dark:bg-red-500/10 border border-red-100 dark:border-red-900/20 rounded-xl">
                <h4 className="text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-wider mb-1">Block Reason</h4>
                <p className="text-sm text-alpha">{activePlayer.statusReason}</p>
              </div>
            )}

            {/* Stats Summary */}
            <div className="grid grid-cols-5 gap-2 p-4 bg-[#FFFEF5] dark:bg-[#1A1914] rounded-xl mb-8 border border-[#FFF9E5] dark:border-[#2D2A1C]">
              {stats.map((stat, i) => (
                <div key={i} className="flex flex-col gap-1">
                  <span className="text-sm text-beta leading-none">{stat.label}</span>
                  <span className="text-base text-alpha truncate">{stat.value}</span>
                </div>
              ))}
            </div>

            {/* Transactions */}
            <div className="mb-6">
              <h4 className="text-sm font-semibold text-beta mb-4">Transactions</h4>
              <div className="border border-[#F2F4F7] dark:border-[#1D1F23] rounded-xl overflow-hidden">
                {transactions.length > 0 ? (
                  transactions.map((tx: any, i: number) => {
                    const header = getTransactionHeader(tx);
                    const { icon, iconBg } = getTransactionIcon(tx);
                    const isOutflow = tx.senderId === activePlayer.id;
                    const displayStatus = tx.status === "success" || tx.status === "successful" ? "Successful" : tx.status.charAt(0).toUpperCase() + tx.status.slice(1);

                    return (
                      <div 
                        key={tx.id} 
                        className={cn(
                          "flex items-center justify-between p-4 bg-white dark:bg-[#0D0E10]",
                          i !== transactions.length - 1 && "border-b border-[#F2F4F7] dark:border-[#1D1F23]"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <div className={cn("h-10 w-10 rounded-full flex items-center justify-center", iconBg)}>
                            {icon}
                          </div>
                          <div className="flex flex-col">
                            <span className="text-sm text-alpha truncate max-w-[200px]">{header}</span>
                            <span className="text-xs text-beta">{formatTxTime(tx.timestamp)}</span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span className={cn(
                            "text-sm font-medium",
                            isOutflow ? "text-[#F04438]" : "text-[#12B76A]"
                          )}>
                            {isOutflow ? "-" : "+"}₦{tx.amount.toLocaleString()}
                          </span>
                          <Badge 
                            variant="secondary" 
                            className={cn(
                              "px-2 py-0 h-5 text-[10px] border-none",
                              displayStatus === "Successful" && "bg-green-50 dark:bg-green-500/20 text-green-600 dark:text-green-100",
                              displayStatus === "Failed" && "bg-red-50 dark:bg-red-500/20 text-red-600 dark:text-red-100",
                              (displayStatus === "Pending" || displayStatus === "Processing") && "bg-amber-50 dark:bg-amber-500/20 text-amber-600 dark:text-amber-100"
                            )}
                          >
                            {displayStatus}
                          </Badge>
                        </div>
                      </div>
                    );
                  })
                ) : isLoading ? (
                  <div className="flex items-center justify-center p-8 bg-white dark:bg-[#0D0E10]">
                    <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center p-8 bg-white dark:bg-[#0D0E10]">
                    <div className="h-12 w-12 rounded-full bg-gray-50 dark:bg-gray-800 flex items-center justify-center mb-3">
                      <X className="h-6 w-6 text-gray-400" />
                    </div>
                    <p className="text-sm text-beta">No transactions found</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <AlertDialog open={isAlertOpen} onOpenChange={(open) => {
            setIsAlertOpen(open);
            if (!open) setReason("");
          }}>
            <AlertDialogTrigger asChild>
              <Button variant={isBlocked ? "default" : "destructive"} className={cn(
                "mt-4",
              )}>
                {isBlocked ? "Unblock User" : "Block User"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="bg-white dark:bg-[#0D0E10] border-none shadow-xl">
              <AlertDialogHeader>
                <AlertDialogTitle className="text-alpha">
                  {isBlocked ? "Unblock User?" : "Block User?"}
                </AlertDialogTitle>
                <AlertDialogDescription className="text-beta">
                  {isBlocked 
                    ? `Are you sure you want to unblock ${activePlayer.name}? they will regain access to their account.`
                    : `Are you sure you want to block ${activePlayer.name}? they will be restricted from logging into the app.`}
                </AlertDialogDescription>
              </AlertDialogHeader>
              
              {!isBlocked && (
                <div className="my-4">
                  <label htmlFor="reason" className="text-sm font-medium text-alpha mb-2 block">
                    Reason for blocking (optional)
                  </label>
                  <Textarea
                    id="reason"
                    placeholder="Enter reason..."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="bg-gray-50 dark:bg-[#1D1F23] border-none focus-visible:ring-1 focus-visible:ring-blue-500"
                  />
                </div>
              )}
              
              <AlertDialogFooter>
                <AlertDialogCancel className="bg-gray-100 dark:bg-gray-800 border-none text-alpha hover:bg-gray-200 dark:hover:bg-gray-700">
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    handleToggleBlock();
                  }}
                  disabled={isUpdating}
                  className={cn(
                    "border-none",
                    isBlocked 
                      ? "bg-[#12B76A] hover:bg-[#0E9054] text-white" 
                      : "bg-[#F04438] hover:bg-[#D92D20] text-white"
                  )}
                >
                  {isUpdating ? "Processing..." : isBlocked ? "Yes, Unblock" : "Yes, Block User"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </DialogContent>
    </Dialog>
  );
}
