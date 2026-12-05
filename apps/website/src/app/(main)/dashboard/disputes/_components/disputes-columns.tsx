import type { ColumnDef } from "@tanstack/react-table";
import { Image as ImageIcon } from "lucide-react";
import type { z } from "zod";

import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import { cn } from "@/lib/utils";
import type { disputeSchema } from "./disputes-schema";

export const disputeColumns: ColumnDef<z.infer<typeof disputeSchema>>[] = [
  {
    accessorKey: "category",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Category" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.category}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "id",
    header: ({ column }) => <DataTableColumnHeader column={column} title="ID" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.id}</div>,
    enableSorting: false,
  },
  {
    accessorKey: "date",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Date" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.date}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "participants",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Participants" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.participants}</div>,
    enableSorting: false,
  },
  {
    accessorKey: "referee",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Referee" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.referee}</div>,
    enableSorting: false,
  },
  {
    accessorKey: "stake",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total Stake" />,
    cell: ({ row }) => (
      <div className="px-2">
        <div className="inline-flex items-center gap-1.5 font-medium text-alpha">
          {row.original.stake.toLocaleString(undefined, { maximumFractionDigits: 2 })}
        </div>
      </div>
    ),
    enableSorting: false,
  },
  {
    accessorKey: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => (
      <div className="px-2">
        <span
          className={cn(
            "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
            row.original.status === "Ongoing"
              ? "bg-[#FFF8EB] dark:bg-amber-500/20 text-[#FDC602] dark:text-amber-100"
              : "bg-[#ECFDF3] dark:bg-green-500/20 text-[#027A48] dark:text-green-100"
          )}
        >
          {row.original.status}
        </span>
      </div>
    ),
    enableSorting: true,
  },
];
