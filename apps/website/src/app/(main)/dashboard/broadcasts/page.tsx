'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useBroadcasts } from '@/hooks/api/queries/use-broadcasts';
import { BroadcastComposer } from './_components/broadcast-composer';
import { BroadcastsSkeleton } from './_components/broadcasts-skeleton';

export default function BroadcastsPage() {
  const { isLoading } = useBroadcasts();

  if (isLoading) {
    return <BroadcastsSkeleton />;
  }

  return (
    <div className="@container/main flex flex-col gap-4 md:gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Broadcasts</h2>
          <p className="text-muted-foreground">Send push notifications to mobile users.</p>
        </div>
      </div>

      <Tabs defaultValue="compose" className="w-full">
        <TabsList>
          <TabsTrigger value="compose">Compose</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="compose" className="mt-4">
          <BroadcastComposer />
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          {/* History list + delivery drill-down are delivered by Plan 05-07. */}
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            No broadcasts yet
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
