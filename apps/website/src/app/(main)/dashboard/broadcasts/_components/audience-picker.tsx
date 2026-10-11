'use client';

import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAudienceUsers } from '@/hooks/api/queries/use-broadcasts';
import type { AudienceSegment } from '@/types/broadcast';
import { AUDIENCE_SEGMENT_OPTIONS } from './broadcast-schema';

interface AudiencePickerProps {
  segment: AudienceSegment;
  onSegmentChange: (segment: AudienceSegment) => void;
  selectedIds: Set<string>;
  onToggleUser: (id: string) => void;
}

/**
 * Segment dropdown + paginated multi-select user list (D-03 / UI-SPEC #1). The
 * selection is a `Set<string>` of user ids; the union with the segment is
 * resolved server-side.
 */
export function AudiencePicker({
  segment,
  onSegmentChange,
  selectedIds,
  onToggleUser,
}: AudiencePickerProps) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  const { data, isLoading } = useAudienceUsers({
    page,
    perPage: 20,
    search: search || undefined,
  });

  const users = data?.data ?? [];
  const meta = data?.meta;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium leading-none">Audience</span>
        <Select
          value={segment}
          onValueChange={(value) => onSegmentChange(value as AudienceSegment)}
        >
          <SelectTrigger id="broadcast-segment" className="w-full">
            <SelectValue placeholder="Select a segment" />
          </SelectTrigger>
          <SelectContent>
            {AUDIENCE_SEGMENT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="relative">
        <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search users by name or username…"
          className="pl-8"
        />
      </div>

      <ScrollArea className="h-56 rounded-md border">
        <div className="flex flex-col">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex h-10 items-center gap-3 px-3">
                <Skeleton className="h-4 w-4" />
                <Skeleton className="h-4 flex-1" />
              </div>
            ))
          ) : users.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No users match your search.</p>
          ) : (
            users.map((user) => {
              const label =
                [user.firstname, user.lastname].filter(Boolean).join(' ') ||
                user.username ||
                user.id;
              return (
                <label
                  key={user.id}
                  className="flex h-10 cursor-pointer items-center gap-3 border-b px-3 last:border-b-0 hover:bg-muted/50"
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.has(user.id)}
                    onChange={() => onToggleUser(user.id)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm">{label}</span>
                  {user.username ? (
                    <span className="truncate text-xs text-muted-foreground">
                      @{user.username}
                    </span>
                  ) : null}
                </label>
              );
            })
          )}
        </div>
      </ScrollArea>

      {meta && meta.lastPage > 1 ? (
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={meta.currentPage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs text-muted-foreground">
            Page {meta.currentPage} of {meta.lastPage}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={meta.currentPage >= meta.lastPage}
            onClick={() => setPage((p) => p + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
