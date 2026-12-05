import * as React from "react";
import { Card } from "@/components/ui/card";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useDataTableInstance } from "@/hooks/use-data-table-instance";
import { DataTable } from "@/components/data-table/data-table";
import { disputeColumns } from "../disputes/_components/disputes-columns";
import type { disputeSchema } from "../disputes/_components/disputes-schema";
import { DisputeDetailsDialog } from "../disputes/_components/dispute-details-dialog";
import type { z } from "zod";
import { useDashboardDisputes } from "@/hooks/api/queries/use-dashboard";
import { Skeleton } from "@/components/ui/skeleton";

export function Disputes() {
  const { data: disputesData = [], isLoading } = useDashboardDisputes();
  const [selectedDispute, setSelectedDispute] = React.useState<z.infer<typeof disputeSchema> | null>(null);

  const table = useDataTableInstance({ 
    data: disputesData, 
    columns: disputeColumns, 
    getRowId: (row) => row.id 
  });

  if (isLoading && !disputesData.length) {
    return (
      <Card className="flex w-full h-full flex-col p-6 xl:col-span-2 border-none shadow-none">
        <div className="flex items-center justify-between pb-6">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-6 w-20" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-[200px] w-full rounded-lg" />
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex w-full h-full flex-col p-6 xl:col-span-2 border-none shadow-none">
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <h3 className="text-alpha text-xl">Dispute</h3>
          <span className="text-beta text-sm italic">(This Week)</span>
        </div>
        <Link
          href="#"
          className="flex items-center text-beta hover:text-alpha transition-colors"
        >
          See all <ChevronRight className="ml-1 h-4 w-4" />
        </Link>
      </div>

      <div className="w-full">
        <div className="overflow-hidden rounded-lg border">
          <DataTable 
            table={table} 
            columns={disputeColumns} 
            onRowClick={(row) => setSelectedDispute(row)}
          />
        </div>
      </div>

      <DisputeDetailsDialog 
        dispute={selectedDispute}
        open={!!selectedDispute}
        onOpenChange={(open) => !open && setSelectedDispute(null)}
      />
    </Card>
  );
}
