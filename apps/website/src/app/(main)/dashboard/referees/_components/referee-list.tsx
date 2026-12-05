"use client";

import * as React from "react";
import { Search, ListFilter } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useDataTableInstance } from "@/hooks/use-data-table-instance";
import { DataTable } from "@/components/data-table/data-table";
import { refereesColumns } from "./referees-columns";
import { refereeSchema } from "./referees-schema";
import type { z } from "zod";

const mockReferees: z.infer<typeof refereeSchema>[] = Array.from({ length: 11 }).map((_, i) => ({
  id: `REF${1000 + i}`,
  email: "wisdomumanah@gmail.com",
  totalGames: [233424, 535, 420, 42320, 22424, 42424, 241432, 52252, 52424, 53535, 233424][i] || 233424,
  dateJoined: "24 March, 2024 | 2:42pm",
  status: "Pending",
}));

export function RefereeList() {
  const [searchQuery, setSearchQuery] = React.useState("");

  const filteredData = React.useMemo(() => {
    return mockReferees.filter((referee) => {
      const matchesSearch = 
        referee.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        referee.id.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesSearch;
    });
  }, [searchQuery]);

  const table = useDataTableInstance({ 
    data: filteredData, 
    columns: refereesColumns, 
    getRowId: (row) => row.id 
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h2 className="text-2xl font-semibold text-alpha">Referee</h2>

        <div className="flex items-center gap-3">
          <div className="relative w-full md:w-[240px]">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-beta" />
            <Input
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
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
        <div className="overflow-hidden rounded-lg border border-[#EAECF0] dark:border-[#1D1F23] bg-white dark:bg-[#1D1F23]">
          <DataTable table={table} columns={refereesColumns} />
        </div>
      </div>
    </div>
  );
}
