import { Card, CardFooter, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function PlayersSkeleton() {
  return (
    <div className="@container/main flex flex-col gap-6 md:gap-8 animate-pulse">
      {/* Stat Cards Skeleton */}
      <div className="grid @4xl/main:grid-cols-3 grid-cols-1 gap-4">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="@container/card h-[160px] border-none shadow-xs bg-card">
            <CardHeader>
              <div className="flex items-center justify-between">
                <Skeleton className="h-12 w-12 rounded-full" />
                <Skeleton className="h-6 w-20" />
              </div>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-1.5 mt-2">
              <div className="w-full space-y-2">
                <Skeleton className="h-4 w-12" />
                <div className="flex justify-between items-end">
                  <div className="space-y-1">
                    <Skeleton className="h-6 w-24" />
                  </div>
                  <Skeleton className="h-10 w-16" />
                </div>
              </div>
            </CardFooter>
          </Card>
        ))}
      </div>

      {/* Players List Skeleton */}
      <div className="flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <Skeleton className="h-10 w-[320px]" />
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-[240px]" />
            <Skeleton className="h-10 w-[80px]" />
          </div>
        </div>

        {/* Table Skeleton */}
        <div className="w-full">
          <div className="overflow-hidden rounded-lg border border-[#EAECF0] dark:border-[#1D1F23] bg-white dark:bg-[#1D1F23]">
            <div className="h-12 border-b border-[#EAECF0] dark:border-[#1D1F23] flex items-center px-6 gap-4">
              <Skeleton className="h-4 w-12 mr-8" />
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-4 flex-1" />
              ))}
              <Skeleton className="h-4 w-10 ml-4" />
            </div>
            <div className="divide-y divide-[#EAECF0] dark:divide-[#1D1F23]">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="h-16 flex items-center px-6 gap-4">
                  <div className="flex items-center gap-3 flex-1">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="space-y-1">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-3 w-16" />
                    </div>
                  </div>
                  {Array.from({ length: 6 }).map((_, j) => (
                    <Skeleton key={j} className="h-4 flex-1" />
                  ))}
                  <Skeleton className="h-8 w-8 rounded-md" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
