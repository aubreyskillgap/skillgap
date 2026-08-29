import { Card, CardHeader, CardFooter, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function DashboardSkeleton() {
  return (
    <section className="flex flex-col gap-8 w-full animate-pulse">
      {/* Banner Skeleton */}
      <Skeleton className="hidden xl:flex h-[128px] w-full rounded-md bg-twitter-blue/20" />

      {/* Section Cards Skeleton */}
      <div className="grid @4xl/main:grid-cols-3 grid-cols-1 gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i} className="@container/card border-none shadow-xs">
            <CardHeader>
              <CardDescription className="flex items-center justify-between">
                <Skeleton className="h-12 w-12 rounded-full" />
                <Skeleton className="h-8 w-16 rounded-md" />
              </CardDescription>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-1.5 mt-2">
              <div className="w-full flex items-end gap-4 justify-between">
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-4 w-12" />
                  <Skeleton className="h-6 w-20" />
                </div>
                <Skeleton className="h-10 w-16" />
              </div>
            </CardFooter>
          </Card>
        ))}
      </div>

      <div className="flex flex-col gap-6 w-full">
        {/* Regional Users & LeaderBoard */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 md:gap-6">
          {/* Regional Users Skeleton */}
          <Card className="flex w-full flex-col gap-6 p-6 xl:col-span-2 border-none shadow-none">
            <div className="flex justify-between items-end">
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-12" />
                <Skeleton className="h-6 w-32" />
              </div>
              <Skeleton className="h-8 w-24" />
            </div>
            <Skeleton className="w-full h-[300px] mt-4 rounded-lg" />
            <div className="flex gap-4 mt-2">
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-6 w-20" />
              <Skeleton className="h-6 w-20" />
            </div>
          </Card>

          {/* LeaderBoard Skeleton */}
          <Card className="flex w-full h-[400px] flex-col p-6 xl:col-span-1 border-none shadow-none">
            <div className="pb-6 w-full flex items-center justify-between">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-4 w-20" />
            </div>
            <div className="flex flex-col gap-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <Skeleton className="h-6 w-6 rounded-sm" />
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="flex flex-col gap-2">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-3 w-16" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-12" />
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Disputes & Estimated Earnings */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 md:gap-6 pb-20">
          {/* Disputes Skeleton */}
          <Card className="flex w-full h-[400px] flex-col p-6 xl:col-span-2 border-none shadow-none">
            <div className="flex items-center justify-between pb-6">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-4 w-16" />
            </div>
            <div className="flex flex-col gap-4">
              <Skeleton className="h-10 w-full" />
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </Card>

          {/* Estimated Earnings Skeleton */}
          <Card className="flex w-full h-[400px] flex-col p-6 xl:col-span-1 border-none shadow-none">
            <div className="flex justify-between items-end pb-6">
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-6 w-24" />
              </div>
              <Skeleton className="h-8 w-20" />
            </div>
            <div className="flex justify-between items-center pb-4">
              <div className="flex gap-2">
                <Skeleton className="h-8 w-20" />
                <Skeleton className="h-8 w-20" />
              </div>
            </div>
            <Skeleton className="w-full h-[200px]" />
          </Card>
        </div>
      </div>
    </section>
  );
}
