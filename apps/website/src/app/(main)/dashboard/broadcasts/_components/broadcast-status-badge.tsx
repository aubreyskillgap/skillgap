'use client';

import { Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { BroadcastStatus } from '@/types/broadcast';

const STATUS_STYLES: Record<BroadcastStatus, string> = {
  scheduled: 'bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  sending: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  sent: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300',
  partial: 'bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
  failed: 'bg-destructive/10 text-destructive',
  cancelled: 'bg-muted text-muted-foreground',
};

const STATUS_LABELS: Record<BroadcastStatus, string> = {
  scheduled: 'Scheduled',
  sending: 'Sending',
  sent: 'Sent',
  partial: 'Partial',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export function BroadcastStatusBadge({ status }: { status: BroadcastStatus }) {
  return (
    <Badge
      variant="outline"
      className={cn('border-transparent', STATUS_STYLES[status] ?? STATUS_STYLES.cancelled)}
    >
      {status === 'sending' ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
      {STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
