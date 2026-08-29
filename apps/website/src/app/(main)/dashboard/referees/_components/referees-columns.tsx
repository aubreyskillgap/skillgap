import type { ColumnDef } from "@tanstack/react-table";
import { MoreVertical } from "lucide-react";
import type { z } from "zod";

import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import { Button } from "@/components/ui/button";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import type { refereeSchema } from "./referees-schema";

export const refereesColumns: ColumnDef<z.infer<typeof refereeSchema>>[] = [
  {
    accessorKey: "email",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Email address" />,
    cell: ({ row }) => <div className="text-alpha font-medium px-2">{row.original.email}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "totalGames",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total games" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.totalGames.toLocaleString()}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "dateJoined",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Date Joined" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.dateJoined}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Registration status" />,
    cell: ({ row }) => <div className="italic text-beta px-2">{row.original.status}</div>,
    enableSorting: true,
  },
  {
    id: "invite",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Invite" />,
    cell: () => (
      <div className="px-2">
        <Button 
          variant="secondary" 
          className="bg-blue-600 hover:bg-blue-700 text-white h-8 text-xs font-medium px-4"
        >
          Resend Invite
        </Button>
      </div>
    ),
  },
  {
    id: "actions",
    cell: () => (
      <div className="px-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreVertical className="h-4 w-4 text-beta" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem className="text-blue-600 font-medium">Revoke Invite</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    ),
  },
];
