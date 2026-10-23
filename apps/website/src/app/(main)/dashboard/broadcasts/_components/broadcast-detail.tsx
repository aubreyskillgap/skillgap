'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  useBroadcast,
  useBroadcastRecipients,
} from '@/hooks/api/queries/use-broadcasts';
import type { RecipientStatus } from '@/types/broadcast';
import { describeAudience, formatAudienceLabel } from './audience-label';
import { BroadcastStatusBadge } from './broadcast-status-badge';
import { useState } from 'react';

const RECIPIENT_STYLES: Record<RecipientStatus, string> = {
  queued: 'bg-muted text-muted-foreground',
  sent: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300',
  failed: 'bg-destructive/10 text-destructive',
  pruned: 'bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
};

function RecipientStatusBadge({ status }: { status: RecipientStatus }) {
  return (
    <Badge variant="outline" className={cn('border-transparent', RECIPIENT_STYLES[status])}>
      {status}
    </Badge>
  );
}

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleString() : '—';

export function BroadcastDetail({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const {
    data: broadcast,
    isLoading: isLoadingBroadcast,
    isError: isBroadcastError,
    refetch: refetchBroadcast,
  } = useBroadcast(id);
  const {
    data: recipients,
    isLoading: isLoadingRecipients,
    isError: isRecipientsError,
    refetch: refetchRecipients,
  } = useBroadcastRecipients(id, { page, perPage: 20 });

  const isLoading = isLoadingBroadcast || isLoadingRecipients;
  const isError = isBroadcastError || isRecipientsError;

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (isError || !broadcast) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center">
        <p className="text-sm text-muted-foreground">
          Couldn&apos;t load this view. Check your connection and try again.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void refetchBroadcast();
            void refetchRecipients();
          }}
        >
          Retry
        </Button>
      </div>
    );
  }

  const rows = recipients?.data ?? [];
  const meta = recipients?.meta;
  const counts = rows.reduce(
    (acc, r) => {
      acc[r.status] = (acc[r.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold" title={broadcast.title}>
              {broadcast.title}
            </p>
            <p className="truncate text-sm text-muted-foreground" title={broadcast.body}>
              {broadcast.body}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <BroadcastStatusBadge status={broadcast.status} />
            {broadcast.status === 'sending' ? (
              <span className="text-xs text-muted-foreground">Updating…</span>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-4 text-sm">
          <span title={describeAudience(broadcast.segment, broadcast.pickedUserIds)}>
            Audience: {formatAudienceLabel(broadcast.segment, broadcast.pickedUserIds)}
          </span>
          <span>
            {broadcast.recipientCount} {broadcast.recipientCount === 1 ? 'recipient' : 'recipients'}{' '}
            (devices)
          </span>
          <span className="text-green-700 dark:text-green-400">Sent: {counts.sent ?? 0}</span>
          <span className="text-destructive">Failed: {counts.failed ?? 0}</span>
          <span className="text-orange-700 dark:text-orange-400">Pruned: {counts.pruned ?? 0}</span>
        </CardContent>
      </Card>

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[220px]">Recipient</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Updated</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="py-8 text-center text-sm text-muted-foreground">
                  No delivery records yet
                </TableCell>
              </TableRow>
            ) : (
              rows.map((recipient) => (
                <TableRow key={recipient.id}>
                  <TableCell className="min-w-[220px]">
                    <span
                      className="block max-w-[220px] truncate font-mono text-xs"
                      title={recipient.userId}
                    >
                      {recipient.userId}
                    </span>
                  </TableCell>
                  <TableCell>
                    <RecipientStatusBadge status={recipient.status} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDate(recipient.updatedAt)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {meta && meta.lastPage > 1 ? (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={meta.currentPage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-xs text-muted-foreground">
            Page {meta.currentPage} of {meta.lastPage}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={meta.currentPage >= meta.lastPage}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
    </div>
  );
}
