'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { AudienceSegment, Broadcast } from '@/types/broadcast';
import { BroadcastStatusBadge } from './broadcast-status-badge';

export const SEGMENT_LABELS: Record<AudienceSegment, string> = {
  all: 'All users',
  openToContest: 'Open to contest',
  onlineNow: 'Online now',
  playersOnly: 'Players only',
};

const formatDate = (value: string | null) =>
  value ? new Date(value).toLocaleString() : '—';

export interface BroadcastColumnActions {
  onView: (broadcast: Broadcast) => void;
  onCancel: (broadcast: Broadcast) => void;
  onReschedule: (broadcast: Broadcast) => void;
}

/**
 * TanStack column definitions for the broadcast history list. The Recipients
 * column is labeled `(devices)` because it is the device-level delivery-row
 * count, distinct from the composer's user-level audience preview (review LOW).
 */
export function buildBroadcastColumns(
  actions: BroadcastColumnActions,
): ColumnDef<Broadcast>[] {
  return [
    {
      accessorKey: 'title',
      header: 'Title',
      cell: ({ row }) => (
        <span className="block max-w-[220px] truncate font-medium" title={row.original.title}>
          {row.original.title}
        </span>
      ),
    },
    {
      accessorKey: 'segment',
      header: 'Audience',
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {SEGMENT_LABELS[row.original.segment] ?? row.original.segment}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <BroadcastStatusBadge status={row.original.status} />,
    },
    {
      id: 'recipients',
      header: 'Recipients (devices)',
      cell: ({ row }) => (
        <span className="text-sm" title="Device-level delivery rows">
          {row.original.recipientCount}
        </span>
      ),
    },
    {
      id: 'timing',
      header: 'Sent / Scheduled at',
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.status === 'scheduled'
            ? `Scheduled ${formatDate(row.original.scheduledAt)}`
            : formatDate(row.original.sentAt ?? row.original.createdAt)}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => {
        const broadcast = row.original;
        const isScheduled = broadcast.status === 'scheduled';
        return (
          <div className="flex justify-end">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Open actions">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => actions.onView(broadcast)}>View</DropdownMenuItem>
                {isScheduled ? (
                  <>
                    <DropdownMenuItem onClick={() => actions.onReschedule(broadcast)}>
                      Reschedule
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-destructive"
                      onClick={() => actions.onCancel(broadcast)}
                    >
                      Cancel Broadcast
                    </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];
}
