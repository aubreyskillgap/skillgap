'use client';

import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useBroadcasts } from '@/hooks/api/queries/use-broadcasts';
import { BroadcastComposer } from './_components/broadcast-composer';
import { BroadcastTable } from './_components/broadcast-table';
import { BroadcastsSkeleton } from './_components/broadcasts-skeleton';

export default function BroadcastsPage() {
  const [tab, setTab] = useState('compose');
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

      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList>
          <TabsTrigger value="compose">Compose</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="compose" className="mt-4">
          <BroadcastComposer />
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <BroadcastTable onNewBroadcast={() => setTab('compose')} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
