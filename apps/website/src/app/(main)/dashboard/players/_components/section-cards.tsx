"use client";

import { LiaChessKingSolid } from "react-icons/lia";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardFooter, CardHeader } from "@/components/ui/card";
import Image from "next/image";
import { usePlayerStats } from "@/hooks/api/queries/use-players";
import { Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export function SectionCards() {
  const { data: stats } = usePlayerStats();

  return (
    <div className="grid @4xl/main:grid-cols-3 grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs dark:*:data-[slot=card]:bg-card">
      <Card className="@container/card">
        <CardHeader>
          <CardDescription className="flex items-center justify-between">
            <div className="h-12 w-12 rounded-full bg-blue-50 dark:bg-blue-600/20 flex items-center justify-center">
              <LiaChessKingSolid className="text-2xl text-blue-600" />
            </div>
            <h3 className="text-xl text-alpha">
              {stats?.playersThisWeek.toLocaleString() || 0}
            </h3>
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1.5 text-sm">
          <div className="w-full flex items-end gap-4 justify-between">
            <div className="flex gap-4 items-end">
              <div>
                <p className="text-beta">
                  New
                </p>
                <p className="text-alpha text-lg">
                  Players
                </p>
              </div>
              <Badge className="bg-green-100 dark:bg-green-600/20 text-green-600 p-1 rounded-sm text-xs border-none">
                +{stats?.playersThisWeek || 0} This Week
              </Badge>
            </div>
            <Image src="/icons/chart.svg" alt="Chart" width={60} height={40} />
          </div>
        </CardFooter>
      </Card>
      <Card className="@container/card">
        <CardHeader>
          <CardDescription className="flex items-center justify-between">
            <div className="h-12 w-12 rounded-full bg-blue-50 dark:bg-blue-600/20 flex items-center justify-center">
              <LiaChessKingSolid className="text-2xl text-blue-600" />
            </div>
            <h3 className="text-xl text-alpha">
              {stats?.activePlayersCount.toLocaleString() || 0}
            </h3>
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1.5 text-sm">
          <div className="w-full flex items-end gap-4 justify-between">
            <div className="flex gap-4 items-end">
              <div>
                <p className="text-beta">
                  Active
                </p>
                <p className="text-alpha text-lg">
                  Players
                </p>
              </div>
              <Badge className="bg-green-100 dark:bg-green-600/20 text-green-600 p-1 rounded-sm text-xs border-none">
                +{stats?.activeThisWeek || 0} This Week
              </Badge>
            </div>
            <Image src="/icons/chart.svg" alt="Chart" width={60} height={40} />
          </div>
        </CardFooter>
      </Card>
      <Card className="@container/card">
        <CardHeader>
          <CardDescription className="flex items-center justify-between">
            <div className="h-12 w-12 rounded-full bg-blue-50 dark:bg-blue-600/20 flex items-center justify-center">
              <LiaChessKingSolid className="text-2xl text-blue-600" />
            </div>
            <h3 className="text-xl text-alpha">
              {stats?.totalPlayers.toLocaleString() || 0}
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
              <Badge className="bg-green-100 dark:bg-green-600/20 text-green-600 p-1 rounded-sm text-xs border-none">
                +{stats?.playersThisWeek || 0} This Week
              </Badge>
            </div>
            <Image src="/icons/chart.svg" alt="Chart" width={60} height={40} />
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
