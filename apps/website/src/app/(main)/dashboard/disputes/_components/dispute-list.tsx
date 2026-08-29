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
import { disputeColumns } from "./disputes-columns";
import { disputeSchema } from "./disputes-schema";
import { DisputeDetailsDialog } from "./dispute-details-dialog";
import type { z } from "zod";

import { Loader2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useDisputes, useDisputeStats } from "@/hooks/api/queries/use-disputes";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

export function DisputeList() {
  const [activeTab, setActiveTab] = React.useState("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(10);
  const [selectedDispute, setSelectedDispute] = React.useState<z.infer<typeof disputeSchema> | null>(null);

  const { data: response, isLoading, error } = useDisputes({
    search: searchQuery,
    page,
    perPage,
    status: activeTab === "all" ? "" : activeTab,
  });

  const { data: stats } = useDisputeStats();

  const disputes = response?.data || [];
  const meta = response?.meta;

  const table = useDataTableInstance({ 
    data: disputes, 
    columns: disputeColumns, 
    getRowId: (row) => row.id 
  });

  const ongoingCount = stats?.totalOngoing ?? "...";
  const resolvedCount = stats?.totalResolved ?? "...";

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    setPage(1);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setPage(1);
  };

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

  if (error || !response) {
    return (
      <div className="flex items-center justify-center min-h-[400px] text-red-500 text-sm">
        Failed to load dispute data. Please try refreshing the page.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <Tabs defaultValue="all" value={activeTab} onValueChange={handleTabChange} className="w-auto">
          <TabsList className="bg-transparent dark:bg-[#1D1F23] border border-[#EAECF0] dark:border-[#1D1F23] h-9 p-0.5 rounded-md gap-1">
            <TabsTrigger
              value="all"
              className="text-xs px-3 font-medium data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600 data-[state=active]:border-blue-600 border border-transparent rounded-md flex items-center gap-2"
            >
              All
              <Badge variant="secondary" className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-100 border-none px-1.5 py-0 h-4 text-[10px]">
                {stats?.totalOngoing !== undefined && stats?.totalResolved !== undefined ? (stats.totalOngoing + stats.totalResolved) : "..."}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="ongoing"
              className="text-xs px-3 font-medium data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600 data-[state=active]:border-blue-600 border border-transparent rounded-md flex items-center gap-2"
            >
              Ongoing
              <Badge variant="secondary" className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-100 border-none px-1.5 py-0 h-4 text-[10px]">
                {ongoingCount}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="resolved"
              className="text-xs px-3 font-medium data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600 data-[state=active]:border-blue-600 border border-transparent rounded-md flex items-center gap-2"
            >
              Resolved
              <Badge variant="secondary" className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-100 border-none px-1.5 py-0 h-4 text-[10px]">
                {resolvedCount}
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
              onChange={handleSearchChange}
              className="pl-10 h-10 border-[#EAECF0] dark:border-[#1D1F23] bg-white dark:bg-[#1D1F23] text-sm"
            />
          </div>
          <Button variant="outline" className="h-10 gap-2 border-[#EAECF0] dark:border-[#1D1F23] bg-white dark:bg-[#1D1F23] text-beta font-normal">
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
            columns={disputeColumns} 
            onRowClick={(row) => setSelectedDispute(row)}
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
                
                {Array.from({ length: meta.totalPages }, (_, i) => i + 1).map((p) => (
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
                ))}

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

      <DisputeDetailsDialog 
        dispute={selectedDispute}
        open={!!selectedDispute}
        onOpenChange={(open) => !open && setSelectedDispute(null)}
      />
    </div>
  );
}
