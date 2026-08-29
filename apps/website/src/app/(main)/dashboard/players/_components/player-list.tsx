"use client";
"use no memo";

import * as React from "react";
import { Search, ListFilter } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useDataTableInstance } from "@/hooks/use-data-table-instance";
import { DataTable } from "@/components/data-table/data-table";
import { usePlayers, usePlayerStats } from "@/hooks/api/queries/use-players";
import { Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { playersColumns } from "./players-columns";
import { playerSchema } from "./players-schema";
import { UserProfileDialog } from "./user-profile-dialog";
import type { z } from "zod";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

export function PlayerList() {
  const [activeTab, setActiveTab] = React.useState("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(10);
  const [selectedPlayer, setSelectedPlayer] = React.useState<z.infer<typeof playerSchema> | null>(null);
  const [isDialogOpen, setIsDialogOpen] = React.useState(false);
  const [dialogIntent, setDialogIntent] = React.useState<string | null>(null);

  const { data: response, isLoading, isError } = usePlayers({
    search: searchQuery,
    page,
    perPage,
    status: activeTab === "all" ? "" : activeTab,
  });

  const { data: stats } = usePlayerStats();

  const emptyPlayers = React.useMemo(() => [], []);
  const players = response?.data?.data || emptyPlayers;
  const meta = response?.data?.meta;

  const handleRowClick = React.useCallback((player: z.infer<typeof playerSchema>, intent: string | null = null) => {
    setSelectedPlayer(player);
    setDialogIntent(intent);
    setIsDialogOpen(true);
  }, []);

  const tableMeta = React.useMemo(() => ({
    onRowClick: handleRowClick
  }), [handleRowClick]);

  const table = useDataTableInstance({ 
    data: players, 
    columns: playersColumns, 
    getRowId: (row) => row.id,
    meta: tableMeta
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex gap-1 h-9 items-center p-0.5 border border-[#EAECF0] dark:border-[#1D1F23] rounded-md w-fit">
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-24" />
          </div>

          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-full md:w-[240px] rounded-md" />
            <Skeleton className="h-10 w-24 rounded-md" />
          </div>
        </div>

        <div className="w-full">
          <div className="overflow-hidden rounded-lg border border-[#EAECF0] dark:border-[#1D1F23] bg-white dark:bg-[#1D1F23]">
            <div className="h-12 border-b border-[#EAECF0] dark:border-[#1D1F23] bg-muted/50 flex items-center px-4 gap-4">
              <Skeleton className="h-4 w-[100px]" />
              <Skeleton className="h-4 w-[150px] ml-12" />
              <Skeleton className="h-4 w-[120px] ml-12" />
            </div>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-16 border-b border-[#EAECF0] dark:border-[#1D1F23] flex items-center px-4 gap-8">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-32 rounded-full" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-6 w-16 ml-auto" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (isError || (!response && !isLoading)) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-red-500 text-sm">
        Failed to load player data. Please try refreshing the page.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <Tabs defaultValue="all" value={activeTab} onValueChange={(val) => {
          setActiveTab(val);
          setPage(1); // Reset to page 1 on tab change
        }} className="w-auto">
          <TabsList className="bg-transparent dark:bg-[#1D1F23] border border-[#EAECF0] dark:border-[#1D1F23] h-9 p-0.5 rounded-md gap-1">
            <TabsTrigger
              value="all"
              className="text-xs px-3 font-medium data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600 data-[state=active]:border-blue-600 border border-transparent rounded-md flex items-center gap-2"
            >
              All
              <Badge variant="secondary" className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-100 border-none px-1.5 py-0 h-4 text-[10px]">
                {stats?.totalPlayers ?? '...'}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="blocked"
              className="text-xs px-3 font-medium data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600 data-[state=active]:border-blue-600 border border-transparent rounded-md flex items-center gap-2"
            >
              Blocked Players
              <Badge variant="secondary" className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-100 border-none px-1.5 py-0 h-4 text-[10px]">
                {stats?.blockedPlayers ?? '...'}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="dispute"
              className="text-xs px-3 font-medium data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600 data-[state=active]:border-blue-600 border border-transparent rounded-md flex items-center gap-2"
            >
              Player with dispute
              <Badge variant="secondary" className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-100 border-none px-1.5 py-0 h-4 text-[10px]">
                {stats?.disputedPlayers ?? '...'}
              </Badge>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex items-center gap-3">
          <div className="relative w-full md:w-[240px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-beta" />
            <Input
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1); // Reset to page 1 on search
              }}
              className="pl-10 h-10 border-[#EAECF0] dark:border-[#1D1F23] bg-white dark:bg-[#1D1F23] text-sm"
            />
          </div>
          <Button variant="outline" className="h-10 gap-2 border-[#EAECF0] text-beta font-normal">
            <ListFilter className="h-4 w-4" />
            Filter
          </Button>
        </div>
      </div>

      <div className="w-full">
        <div className="overflow-hidden min-h-60 rounded-lg border border-[#EAECF0] dark:border-[#1D1F23] bg-white dark:bg-[#1D1F23]">
          <DataTable 
            key={activeTab}
            table={table} 
            columns={playersColumns} 
            onRowClick={handleRowClick}
          />
        </div>

        {meta && meta.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-center">
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious 
                    href="#" 
                    onClick={(e) => {
                      e.preventDefault();
                      if (meta.hasPrevPage) setPage(p => p - 1);
                    }}
                    className={!meta.hasPrevPage ? "pointer-events-none opacity-50" : ""}
                  />
                </PaginationItem>
                
                {(() => {
                  const pages: (number | string)[] = [];
                  if (meta.totalPages <= 7) {
                    for (let i = 1; i <= meta.totalPages; i++) pages.push(i);
                  } else {
                    pages.push(1);
                    if (page > 3) pages.push('ellipsis-1');
                    const startPage = Math.max(2, page - 1);
                    const endPage = Math.min(meta.totalPages - 1, page + 1);
                    for (let i = startPage; i <= endPage; i++) pages.push(i);
                    if (page < meta.totalPages - 2) pages.push('ellipsis-2');
                    pages.push(meta.totalPages);
                  }
                  
                  return pages.map((p) => {
                    if (typeof p === 'string') {
                      return (
                        <PaginationItem key={p}>
                          <PaginationEllipsis />
                        </PaginationItem>
                      );
                    }
                    
                    return (
                      <PaginationItem key={p}>
                        <PaginationLink 
                          href="#" 
                          isActive={p === page}
                          onClick={(e) => {
                            e.preventDefault();
                            setPage(p);
                          }}
                        >
                          {p}
                        </PaginationLink>
                      </PaginationItem>
                    );
                  });
                })()}

                <PaginationItem>
                  <PaginationNext 
                    href="#" 
                    onClick={(e) => {
                      e.preventDefault();
                      if (meta.hasNextPage) setPage(p => p + 1);
                    }}
                    className={!meta.hasNextPage ? "pointer-events-none opacity-50" : ""}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        )}
      </div>

      <UserProfileDialog 
        player={selectedPlayer}
        open={isDialogOpen}
        onOpenChange={(open) => {
          setIsDialogOpen(open);
          if (!open) {
            setDialogIntent(null);
            setSelectedPlayer(null);
          }
        }}
        initialIntent={dialogIntent}
      />
    </div>
  );
}
