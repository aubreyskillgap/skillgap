import type { ColumnDef } from "@tanstack/react-table";
import { MoreVertical } from "lucide-react";
import type { z } from "zod";
import Image from "next/image";

import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import type { playerSchema } from "./players-schema";
import { cn } from "@/lib/utils";

export const playersColumns: ColumnDef<z.infer<typeof playerSchema>>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Name" />,
    cell: ({ row }) => {
      const { name, username } = row.original;
      return (
        <div className="flex items-center gap-3 px-2">
          <Avatar className="h-10 w-10 border border-[#EAECF0]">
            <AvatarImage src={row.original.avatar ?? ""} />
            <AvatarFallback className="bg-[#F9FAFB] text-xs font-bold text-[#FDC602]">
              {name.split(" ").map(n => n[0]).join("")}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-sm font-bold text-alpha">{name}</span>
            <span className="text-xs text-beta">@{username}</span>
          </div>
        </div>
      );
    },
    enableSorting: true,
  },
  {
    accessorKey: "totalGames",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total games" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.totalGames.toLocaleString()}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "totalDispute",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total Dispute" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.totalDispute}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "dateJoined",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Date Joined" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.dateJoined}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "country",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Country" />,
    cell: ({ row }) => {
      const country = row.original.country;
      return (
        <div className="flex items-center gap-2 px-2">
          <div className="relative h-4 w-6 overflow-hidden rounded-xs">
             {/* Mock flag icon using public image or just a generic placeholder if unavailable */}
             <Image 
               src={`https://flagcdn.com/w20/${country.toLowerCase() === "nigeria" ? "ng" : "us"}.png`}
               alt={country}
               fill
               className="object-cover"
             />
          </div>
          <span className="text-beta">{country}</span>
        </div>
      );
    },
    enableSorting: true,
  },
  {
    accessorKey: "totalEarnings",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Total earnings" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.totalEarnings}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => {
      const status = row.original.status;
      return (
        <div className="px-2 capitalize">
          <Badge 
            variant="secondary" 
            className={cn(
              "px-2 py-0 h-5 text-[10px] border-none",
              status === "active" && "bg-green-50 dark:bg-green-500/20 text-green-600 dark:text-green-100",
              status === "blocked" && "bg-red-50 dark:bg-red-500/20 text-red-600 dark:text-red-100",
              status === "with_dispute" && "bg-amber-50 dark:bg-amber-500/20 text-amber-600 dark:text-amber-100"
            )}
          >
            {status === "with_dispute" ? "Active Dispute" : status.replace("_", " ")}
          </Badge>
        </div>
      );
    },
    enableSorting: true,
  },
  {
    accessorKey: "winnings",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Winnings" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.winnings}</div>,
    enableSorting: true,
  },
  {
    id: "actions",
    cell: ({ row, table }) => {
      const player = row.original;
      const isBlocked = player.status === "blocked";
      // Access the meta from the table to call custom handlers if needed, 
      // but here we likely rely on row click handler in PlayerList or custom context.
      // Since players-columns is used by DataTable, we can use table.options.meta
      const meta = table.options.meta as any;

      return (
        <div className="px-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <span className="sr-only">Open menu</span>
                <MoreVertical className="h-4 w-4 text-beta" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="bg-white dark:bg-[#0D0E10] border-[#EAECF0] dark:border-[#1D1F23]">
              <DropdownMenuItem onClick={() => meta?.onRowClick(player)}>
                View Profile
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={(e) => {
                  e.stopPropagation();
                  meta?.onRowClick(player, "toggle_block");
                }}
                className={isBlocked ? "text-green-600" : "text-red-600"}
              >
                {isBlocked ? "Unblock User" : "Block User"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
  },
];
