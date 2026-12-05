import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { useDashboardLeaderboard } from "@/hooks/api/queries/use-dashboard";
import { Skeleton } from "@/components/ui/skeleton";

export function LeaderBoard() {
  const { data: leaderboardData = [], isLoading } = useDashboardLeaderboard();

  const getRankStyle = (index: number) => {
    switch (index) {
      case 0:
        return "bg-[#FDC602] text-white"; // Gold
      case 1:
        return "bg-[#A8A8A8] text-white"; // Silver
      case 2:
        return "bg-[#CF9905] text-white"; // Bronze
      default:
        return "bg-[#626262] text-white"; // Dark Gray
    }
  };

  if (isLoading && !leaderboardData.length) {
    return (
      <Card className="flex w-full h-full flex-col p-6 xl:col-span-1 border-none shadow-none">
        <div className="flex items-baseline gap-2 pb-6">
          <Skeleton className="h-8 w-32" />
        </div>
        <div className="flex flex-col gap-4">
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="gap-1 flex flex-col">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3 w-16" />
                </div>
              </div>
              <Skeleton className="h-6 w-12" />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex w-full h-full flex-col p-6 xl:col-span-1 border-none shadow-none">
      <div className="flex items-baseline gap-2 pb-6">
        <h3 className="text-alpha text-xl">Leader Board</h3>
        <span className="text-beta text-sm italic">(This Week)</span>
      </div>
      <div className="flex flex-col gap-2 overflow-y-auto">
        {leaderboardData.length === 0 && (
          <div className="flex items-center justify-center h-full text-beta">
            No data available
          </div>
        )}
        {leaderboardData.map((user, index) => (
          <div
            key={user.id}
            className={cn(
              "flex items-center justify-between p-3 rounded-lg",
              index % 2 === 0 ? "bg-[#F7F7F7] dark:bg-[#1D1F20]" : "bg-transparent"
            )}
          >
            <div className="flex items-center gap-4">
              <div
                className={cn(
                  "flex h-6 w-6 items-center justify-center text-[10px] font-bold shrink-0",
                  getRankStyle(index)
                )}
                style={{
                  clipPath: 'polygon(50% 0%, 93% 25%, 93% 75%, 50% 100%, 7% 75%, 7% 25%)'
                }}
              >
                {index + 1}
              </div>
              <div className="relative">
                <Avatar className="h-[42px] w-[42px] border border-[#ffeded] bg-[#ffeded] p-[1.5px] shadow-sm">
                  <AvatarImage className="rounded-full object-cover" src={user.avatar || "/images/avatar.png"} alt={user.name} />
                  <AvatarFallback className="rounded-full bg-blue-100 text-blue-500 font-semibold">{user.name.substring(0,2).toUpperCase()}</AvatarFallback>
                </Avatar>
              </div>
              <span className="text-alpha text-sm font-medium ml-2">{user.name} <span className="text-xs text-beta font-normal block">{user.handle}</span></span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-beta text-base font-medium">
                {user.score > 0 ? `₦${user.score.toLocaleString()}` : "₦0"}
              </span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
