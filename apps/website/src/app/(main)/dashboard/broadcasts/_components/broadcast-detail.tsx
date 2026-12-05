'use client';

import { useState } from 'react';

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
import type {
  BroadcastRecipientGroup,
  BroadcastRecipientSummary,
  RecipientStatus,
  RecipientStatusCounts as RecipientStatusCountsMap,
} from '@/types/broadcast';
import { describeAudience, formatAudienceLabel } from './audience-label';
import { BroadcastStatusBadge } from './broadcast-status-badge';
import { formatUserLabel } from './user-label';

const RECIPIENT_STYLES: Record<RecipientStatus, string> = {
  queued: 'bg-muted text-muted-foreground',
  sent: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300',
  failed: 'bg-destructive/10 text-destructive',
  pruned: 'bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
};

const RECIPIENT_STATUS_ORDER: RecipientStatus[] = ['queued', 'sent', 'failed', 'pruned'];

const EMPTY_COUNTS = (): RecipientStatusCountsMap => ({
  queued: 0,
  sent: 0,
  failed: 0,
  pruned: 0,
});

/**
 * Per-user delivery breakdown. A user can own several device rows, so one
 * user's row shows every status it accumulated (e.g. "Sent 1 · Failed 1")
 * instead of a single device's status.
 */
function RecipientStatusCounts({ counts }: { counts: RecipientStatusCountsMap }) {
  const present = RECIPIENT_STATUS_ORDER.filter((status) => counts[status] > 0);

  if (present.length === 0) {
    return <span className="text-sm text-muted-foreground">—</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      {present.map((status) => (
        <Badge variant="outline" key={status} className={cn('gap-1 border-transparent', RECIPIENT_STYLES[status])}>
          <span className="capitalize">{status}</span>
          <span className="font-mono text-xs">{counts[status]}</span>
        </Badge>
      ))}
    </div>
  );
}

const sumCounts = (rows: BroadcastRecipientGroup[]): RecipientStatusCountsMap =>
  rows.reduce((acc, row) => {
    for (const status of RECIPIENT_STATUS_ORDER) {
      acc[status] += row.counts[status] ?? 0;
    }
    return acc;
  }, EMPTY_COUNTS());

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

  // `summary` is whole-broadcast; the fallback is page-scoped and only used
  // against an older API that has not shipped the grouped shape yet.
  const summary: BroadcastRecipientSummary = recipients?.summary ?? {
    users: meta?.total ?? rows.length,
    devices: broadcast.recipientCount,
    ...sumCounts(rows),
  };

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
            {summary.users} {summary.users === 1 ? 'recipient' : 'recipients'} · {summary.devices}{' '}
            {summary.devices === 1 ? 'device' : 'devices'}
          </span>
          <span className="text-green-700 dark:text-green-400">Sent: {summary.sent}</span>
          <span className="text-destructive">Failed: {summary.failed}</span>
          <span className="text-orange-700 dark:text-orange-400">Pruned: {summary.pruned}</span>
        </CardContent>
      </Card>

      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[220px]">Recipient</TableHead>
              <TableHead>Delivery</TableHead>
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
              rows.map((recipient) => {
                const displayName = formatUserLabel(recipient);
                const secondary = [
                  recipient.username && displayName !== recipient.username ? `@${recipient.username}` : null,
                  `${recipient.deviceCount} ${recipient.deviceCount === 1 ? 'device' : 'devices'}`,
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <TableRow key={recipient.userId}>
                    <TableCell className="min-w-[220px]">
                      <div className="max-w-[280px]">
                        <span className="block truncate font-medium" title={recipient.userId}>
                          {displayName}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{secondary}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <RecipientStatusCounts counts={recipient.counts} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDate(recipient.lastUpdatedAt)}
                    </TableCell>
                  </TableRow>
                );
              })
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
