import type { ColumnDef } from "@tanstack/react-table";
import { Dot, MoreVertical } from "lucide-react";
import type { z } from "zod";

import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header";
import { formatDistanceToNow } from "date-fns";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { adminSchema, roleSchema, permissionSchema } from "./schema";

export const getAdminColumns = (
  onEdit: (id: string) => void,
  onSuspend: (id: string, currentStatus: string) => void,
  onRemove: (id: string, name: string) => void
): ColumnDef<z.infer<typeof adminSchema>>[] => [
  {
    accessorKey: "name",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Admin Name" />,
    cell: ({ row }) => {
      const { name, email, image } = row.original;
      return (
        <div className="flex items-center gap-3 px-2">
          <Avatar className="h-10 w-10 border border-[#EAECF0] dark:border-[#1D1F23]">
            <AvatarImage src={image || ""} />
            <AvatarFallback className="bg-[#F9FAFB] dark:bg-[#1D1F23] capitalize text-xs font-bold text-[#FDC602]">
              {name.split(" ").map(n => n[0]).join("")}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-sm font-bold text-alpha capitalize">{name}</span>
            <span className="text-xs text-beta">{email}</span>
          </div>
        </div>
      );
    },
    enableSorting: true,
  },
  {
    accessorKey: "role",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Role" />,
    cell: ({ row }) => <div className="text-beta px-2 capitalize">{row.original.role}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "status",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Status" />,
    cell: ({ row }) => {
      const status = row.original.status;
      return (
        <div className="px-2">
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
              status === "Active" ? "bg-[#ECFDF3] dark:bg-green-500/20 text-[#027A48] dark:text-green-100" :
              status === "Inactive" ? "bg-[#F2F4F7] dark:bg-gray-500/20 text-[#344054] dark:text-gray-100" :
              "bg-[#FFF8EB] dark:bg-amber-500/20 text-[#FDC602] dark:text-amber-100"
            )}
          >
            {status}
          </span>
        </div>
      );
    },
    enableSorting: true,
  },
  {
    accessorKey: "lastActive",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Last Active" />,
    cell: ({ row }) => {
      const lastActive = row.original.lastActive;
      const isOnline = row.original.isOnline;

      return (
        <div className="text-beta px-2">
          {isOnline ? (
            <Badge variant="outline" className="text-[#027A48] border-[#027A48] dark:text-green-100 dark:border-green-100">
              <div className="size-2 rounded-full bg-green-500"/>
              Online
            </Badge>
          ) : (
            lastActive ? formatDistanceToNow(new Date(lastActive), { addSuffix: true }) : "Never"
          )}
        </div>
      );
    },
    enableSorting: true,
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const { id, status, name } = row.original;
      return (
        <div className="px-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <span className="sr-only">Open menu</span>
                <MoreVertical className="h-4 w-4 text-beta" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onEdit(id)}>Edit Admin</DropdownMenuItem>
              {status !== "Pending" && (
                <DropdownMenuItem onClick={() => onSuspend(id, status)}>
                  {status === "Inactive" ? "Reactivate Admin" : "Suspend Admin"}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem 
                className="text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/30"
                onClick={() => onRemove(id, name)}
              >
                Remove Admin
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
  },
];

export const getRoleColumns = (
  onEdit: (role: any) => void,
  onDelete: (id: string, name: string) => void
): ColumnDef<z.infer<typeof roleSchema>>[] => [
  {
    accessorKey: "name",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Role Name" />,
    cell: ({ row }) => <div className="text-alpha min-w-xs font-bold px-2 capitalize">{row.original.name}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "description",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Description" />,
    cell: ({ row }) => <div className="text-beta px-2 min-w-xs max-w-md truncate">{row.original.description || "No description"}</div>,
    enableSorting: false,
  },
  {
    accessorKey: "permissions",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Permissions" />,
    cell: ({ row }) => {
      const permissions = row.original.permissions || [];
      const showCount = 5;
      const displayPermissions = permissions.slice(0, showCount);
      const remainingCount = permissions.length - showCount;

      return (
        <div className="flex flex-wrap gap-1 px-2 max-w-sm items-center">
          {displayPermissions.map((perm: string) => (
            <Badge 
              key={perm} 
              variant="secondary" 
              className="bg-[#F2F4F7] dark:bg-gray-500/20 text-[#344054] dark:text-gray-100 border-none font-normal text-xs py-1 px-1.5"
            >
              {perm}
            </Badge>
          ))}
          {remainingCount > 0 && (
            <span className="text-[10px] text-beta font-medium ml-1">
              +{remainingCount} more
            </span>
          )}
          {permissions.length === 0 && (
            <span className="text-xs text-beta italic">No permissions</span>
          )}
        </div>
      );
    },
    enableSorting: false,
  },
  {
    accessorKey: "userCount",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Users" />,
    cell: ({ row }) => <div className="text-beta px-2">{row.original.userCount} Admins</div>,
    enableSorting: true,
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const { id, name } = row.original;
      const isSystemRole = ["admin", "super admin", "user"].includes(name.toLowerCase());
      return (
        <div className="px-2 text-right">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <span className="sr-only">Open menu</span>
                <MoreVertical className="h-4 w-4 text-beta" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onEdit(row.original)}>
                Edit Role
              </DropdownMenuItem>
              {!isSystemRole && (
                <DropdownMenuItem 
                  className="text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/30"
                  onClick={() => onDelete(id, name)}
                >
                  Delete Role
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
  },
];

export const getPermissionColumns = (
  onEdit: (permission: any) => void,
  onDelete: (id: string, name: string) => void
): ColumnDef<z.infer<typeof permissionSchema>>[] => [
  {
    accessorKey: "name",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Permission Name" />,
    cell: ({ row }) => <div className="text-alpha min-w-xs max-w-sm font-bold px-2">{row.original.name}</div>,
    enableSorting: true,
  },
  {
    accessorKey: "description",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Description" />,
    cell: ({ row }) => <div className="text-beta px-2 min-w-xs max-w-sm truncate">{row.original.description || "No description"}</div>,
    enableSorting: false,
  },
  {
    accessorKey: "module",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Module" />,
    cell: ({ row }) => (
      <div className="px-2">
        <Badge variant="secondary" className="bg-[#F2F4F7] dark:bg-gray-500/20 text-[#344054] dark:text-gray-100 border-none font-medium">
          {row.original.module || "General"}
        </Badge>
      </div>
    ),
    enableSorting: true,
  },
  {
    id: "actions",
    cell: ({ row }) => (
      <div className="px-2 text-right">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreVertical className="h-4 w-4 text-beta" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onEdit(row.original)}>
              Edit Permission
            </DropdownMenuItem>
            <DropdownMenuItem 
              className="text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-950/30"
              onClick={() => onDelete(row.original.id, row.original.name)}
            >
              Delete Permission
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    ),
  },
];
