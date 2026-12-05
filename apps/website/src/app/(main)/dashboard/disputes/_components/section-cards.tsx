'use client'

import { Loader2 } from "lucide-react";
import { HiOutlineExclamationTriangle } from "react-icons/hi2";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import Image from "next/image";
import { useDisputeStats } from "@/hooks/api/queries/use-disputes";

export function SectionCards() {
  const { data: stats, isLoading } = useDisputeStats();

  if (isLoading) {
    return (
      <div className="grid @2xl/main:grid-cols-2 grid-cols-1 gap-4">
        {[1, 2].map((i) => (
          <Card key={i} className="@container/card h-[162px]">
            <CardHeader>
              <CardDescription className="flex items-center justify-between">
                <Skeleton className="h-12 w-12 rounded-full" />
                <Skeleton className="h-7 w-12" />
              </CardDescription>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-1.5 mt-auto">
              <div className="w-full flex items-end gap-4 justify-between">
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-6 w-24" />
                </div>
                <div className="flex flex-col gap-2 items-end">
                  <Skeleton className="h-5 w-24 rounded-sm" />
                  <Skeleton className="h-10 w-[60px]" />
                </div>
              </div>
            </CardFooter>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid @2xl/main:grid-cols-2 grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs dark:*:data-[slot=card]:bg-card">
      <Card className="@container/card">
        <CardHeader>
          <CardDescription className="flex items-center justify-between">
            <div className="h-12 w-12 rounded-full bg-yellow-50 dark:bg-yellow-600/20 flex items-center justify-center">
              <HiOutlineExclamationTriangle className="text-2xl text-yellow-600" />
            </div>
            <h3 className="text-xl text-alpha">
              {stats?.totalOngoing?.toLocaleString() || 0}
            </h3>
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1.5 text-sm">
          <div className="w-full flex items-end gap-4 justify-between">
            <div className="flex gap-4 items-end">
              <div>
                <p className="text-beta">
                  Ongoing
                </p>
                <p className="text-alpha text-lg">
                  Disputes
                </p>
              </div>
              <Badge className="bg-green-100 dark:bg-green-600/20 text-green-600 p-1 rounded-sm text-xs">
                {stats?.ongoingThisWeek || 0}+ This Week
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
              <HiOutlineExclamationTriangle className="text-2xl text-blue-600" />
            </div>
            <h3 className="text-xl text-alpha">
              {stats?.totalResolved?.toLocaleString() || 0}
            </h3>
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex-col items-start gap-1.5 text-sm">
          <div className="w-full flex items-end gap-4 justify-between">
            <div className="flex gap-4 items-end">
              <div>
                <p className="text-beta">
                  Resolved
                </p>
                <p className="text-alpha text-lg">
                  Disputes
                </p>
              </div>
              <Badge className="bg-green-100 dark:bg-green-600/20 text-green-600 p-1 rounded-sm text-xs">
                {stats?.resolvedThisWeek || 0}+ This Week
              </Badge>
            </div>
            <Image src="/icons/chart.svg" alt="Chart" width={60} height={40} />
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
