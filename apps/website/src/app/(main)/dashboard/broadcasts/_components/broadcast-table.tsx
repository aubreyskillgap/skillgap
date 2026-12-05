'use client';

import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useBroadcasts,
  useCancelBroadcast,
  useRescheduleBroadcast,
} from '@/hooks/api/queries/use-broadcasts';
import type { Broadcast } from '@/types/broadcast';
import { BroadcastDetail } from './broadcast-detail';
import { buildBroadcastColumns } from './broadcast-columns';

const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function BroadcastTable({ onNewBroadcast }: { onNewBroadcast?: () => void }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Broadcast | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<Broadcast | null>(null);
  const [rescheduleValue, setRescheduleValue] = useState('');

  const { data, isLoading, isError, refetch } = useBroadcasts({
    search: search || undefined,
    page,
    perPage: 10,
  });
  const cancelBroadcast = useCancelBroadcast();
  const rescheduleBroadcast = useRescheduleBroadcast();

  const columns = useMemo(
    () =>
      buildBroadcastColumns({
        onView: (b) => setDetailId(b.id),
        onCancel: (b) => setCancelTarget(b),
        onReschedule: (b) => {
          setRescheduleTarget(b);
          setRescheduleValue(toLocalInput(b.scheduledAt));
        },
      }),
    [],
  );

  const table = useReactTable({
    data: data?.data ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const meta = data?.meta;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search broadcasts…"
            className="pl-8"
          />
        </div>
        {onNewBroadcast ? (
          <Button variant="outline" onClick={onNewBroadcast}>
            New Broadcast
          </Button>
        ) : null}
      </div>

      {isError ? (
        <div className="flex flex-col items-center gap-2 rounded-md border py-10 text-center">
          <p className="text-sm text-muted-foreground">
            Couldn&apos;t load this view. Check your connection and try again.
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {columns.map((_c, j) => (
                      <TableCell key={j}>
                        <Skeleton className="h-4 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="py-12 text-center text-sm text-muted-foreground"
                  >
                    <div className="flex flex-col items-center gap-3">
                      <span className="text-base font-semibold text-foreground">
                        No broadcasts yet
                      </span>
                      <span>Send your first push notification to reach mobile users.</span>
                      {onNewBroadcast ? (
                        <Button size="sm" onClick={onNewBroadcast}>
                          New Broadcast
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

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

      {/* Detail dialog */}
      <Dialog open={!!detailId} onOpenChange={(open) => !open && setDetailId(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Broadcast delivery</DialogTitle>
          </DialogHeader>
          {detailId ? <BroadcastDetail id={detailId} /> : null}
        </DialogContent>
      </Dialog>

      {/* Cancel confirmation */}
      <AlertDialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel broadcast</AlertDialogTitle>
            <AlertDialogDescription>
              Cancel this scheduled broadcast? It will not be sent to anyone, and this can&apos;t be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (cancelTarget) cancelBroadcast.mutate(cancelTarget.id);
                setCancelTarget(null);
              }}
            >
              Cancel Broadcast
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reschedule dialog */}
      <Dialog
        open={!!rescheduleTarget}
        onOpenChange={(open) => !open && setRescheduleTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule broadcast</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1 py-2">
            <Label htmlFor="reschedule-at">Send at</Label>
            <Input
              id="reschedule-at"
              type="datetime-local"
              value={rescheduleValue}
              onChange={(e) => setRescheduleValue(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRescheduleTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (rescheduleTarget && rescheduleValue) {
                  rescheduleBroadcast.mutate({
                    id: rescheduleTarget.id,
                    scheduledAt: new Date(rescheduleValue).toISOString(),
                  });
                }
                setRescheduleTarget(null);
              }}
            >
              Reschedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
