import { TrendingDown, TrendingUp } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import Image from "next/image";
import { useDashboardStats } from "@/hooks/api/queries/use-dashboard";
import { Skeleton } from "@/components/ui/skeleton";

interface SectionCardsProps {
  period: 'weekly' | 'monthly' | 'yearly';
}

export function SectionCards({ period }: SectionCardsProps) {
  const { data: stats, isLoading } = useDashboardStats(period);
  const periodLabel = period === 'weekly' ? 'This Week' : period === 'monthly' ? 'This Month' : 'This Year';
  
  if (isLoading && !stats) {
    return (
      <div className="grid @4xl/main:grid-cols-3 grid-cols-1 gap-4">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="h-[180px] w-full">
            <CardHeader className="gap-2">
              <Skeleton className="h-12 w-12 rounded-full" />
              <Skeleton className="h-8 w-24" />
            </CardHeader>
            <CardFooter>
              <Skeleton className="h-6 w-full" />
            </CardFooter>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid @4xl/main:grid-cols-3 grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs dark:*:data-[slot=card]:bg-card">
      <Card className="@container/card">
        <CardHeader>
          <CardDescription className="flex items-center justify-between">
            <div className="h-12 w-12 rounded-full bg-background flex items-center justify-center">
              <Image src="/icons/caution.svg" alt="Disputes" width={24} height={24} />
            </div>
            <h3 className="text-xl text-alpha">
              {stats?.totalDisputes?.toLocaleString() ?? 0}
            </h3>
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1.5 text-sm">
          <div className="w-full flex items-end gap-4 justify-between">
            <div className="flex gap-4 items-end">
              <div>
                <p className="text-beta">
                  Total
                </p>
                <p className="text-alpha text-lg">
                  Disputes
                </p>
              </div>
              <Badge className="bg-light-green dark:bg-green-600/20 text-green-600 p-1 rounded-sm text-xs">
                {stats?.disputesInPeriod ?? 0}+ {periodLabel}
              </Badge>
            </div>
            <Image src="/icons/chart.svg" alt="Chart" width={60} height={40} />
          </div>
        </CardFooter>
      </Card>
      <Card className="@container/card">
        <CardHeader>
          <CardDescription className="flex items-center justify-between">
            <div className="h-12 w-12 rounded-full bg-background flex items-center justify-center">
              <Image src="/icons/rook.svg" alt="Players" width={24} height={24} />
            </div>
            <h3 className="text-xl text-alpha">
              {stats?.totalPlayers?.toLocaleString() ?? 0}
            </h3>
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1.5 text-sm">
          <div className="w-full flex items-end gap-4 justify-between">
            <div className="flex gap-4 items-end">
              <div>
                <p className="text-beta">
                  Total
                </p>
                <p className="text-alpha text-lg">
                  Players
                </p>
              </div>
              <Badge className="bg-light-green dark:bg-green-600/20 text-green-600 p-1 rounded-sm text-xs">
                {stats?.playersInPeriod ?? 0}+ {periodLabel}
              </Badge>
            </div>
            <Image src="/icons/chart.svg" alt="Chart" width={60} height={40} />
          </div>
        </CardFooter>
      </Card>
      <Card className="@container/card">
        <CardHeader>
          <CardDescription className="flex items-center justify-between">
            <div className="h-12 w-12 rounded-full bg-background flex items-center justify-center">
              <Image src="/icons/whistle.svg" alt="Referees" width={24} height={24} />
            </div>
            <h3 className="text-xl text-alpha">
              {stats?.totalReferees?.toLocaleString() ?? 0}
            </h3>
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1.5 text-sm">
          <div className="w-full flex items-end gap-4 justify-between">
            <div className="flex gap-4 items-end">
              <div>
                <p className="text-beta">
                  Total
                </p>
                <p className="text-alpha text-lg">
                  Referees
                </p>
              </div>
              <Badge className="bg-light-green dark:bg-green-600/20 text-green-600 p-1 rounded-sm text-xs">
                {stats?.refereesInPeriod ?? 0}+ {periodLabel}
              </Badge>
            </div>
            <Image src="/icons/chart.svg" alt="Chart" width={60} height={40} />
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
