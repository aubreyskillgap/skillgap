'use client';

import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useRecipientCount } from '@/hooks/api/queries/use-broadcasts';
import type { AudienceSegment } from '@/types/broadcast';

interface RecipientCountPreviewProps {
  segment: AudienceSegment;
  userIds: string[];
  scheduledAt?: string;
  onCountChange?: (state: {
    count: number | null;
    isLoading: boolean;
    isError: boolean;
  }) => void;
}

/**
 * Debounced (400ms) live recipient count (UI-SPEC #1-3, D-04/D-06). Labels the
 * number as the eligible recipient AUDIENCE (distinct users) so it is not
 * confused with the device-level `sent/total` in the history view (review LOW).
 */
export function RecipientCountPreview({
  segment,
  userIds,
  scheduledAt,
  onCountChange,
}: RecipientCountPreviewProps) {
  const key = `${segment}|${userIds.join(',')}`;
  const [debouncedKey, setDebouncedKey] = useState(key);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedKey(key), 400);
    return () => clearTimeout(timer);
  }, [key]);

  const [debouncedSegment, debouncedIds] = debouncedKey.split('|');
  const ids = debouncedIds ? debouncedIds.split(',') : [];

  const { data, isLoading, isError } = useRecipientCount({
    segment: debouncedSegment as AudienceSegment,
    userIds: ids,
  });

  useEffect(() => {
    onCountChange?.({ count: data ?? null, isLoading, isError });
  }, [data, isLoading, isError, onCountChange]);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        {isLoading ? (
          <>
            <Skeleton className="h-6 w-24" />
            <Spinner className="h-4 w-4" />
          </>
        ) : isError ? (
          <span className="text-sm text-muted-foreground">recipient count unavailable</span>
        ) : (
          <span className="text-xl font-semibold">
            {data} eligible {data === 1 ? 'recipient' : 'recipients'}
          </span>
        )}
      </div>

      {!isLoading && !isError && data === 0 ? (
        <p className="text-xs text-muted-foreground">
          No eligible recipients for this audience.
        </p>
      ) : null}

      {scheduledAt ? (
        <p className="text-xs text-muted-foreground">
          Preview only — recipients are resolved when the broadcast sends.
        </p>
      ) : null}
    </div>
  );
}
