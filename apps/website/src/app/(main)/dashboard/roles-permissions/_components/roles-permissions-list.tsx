"use client";
"use no memo";

import React, { useState, useMemo, useCallback } from "react";
import { Search, ListFilter, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useDataTableInstance } from "@/hooks/use-data-table-instance";
import { DataTable } from "@/components/data-table/data-table";
import { getAdminColumns, getRoleColumns, getPermissionColumns } from "./columns";
import { AdminDialog } from "./admin-dialog";
import { SuspendAdminDialog } from "./suspend-admin-dialog";
import { RemoveAdminDialog } from "./remove-admin-dialog";
import { RoleDialog } from "./role-dialog";
import { RoleDeleteDialog } from "./role-delete-dialog";
import { PermissionDialog } from "./permission-dialog";
import { PermissionDeleteDialog } from "./permission-delete-dialog";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

import { useAdmins } from "@/hooks/api/queries/use-admins";
import { useRoles } from "@/hooks/api/queries/use-roles";
import { usePermissions } from "@/hooks/api/queries/use-permissions";
import { useRolesPermissionsSummary } from "@/hooks/api/queries/use-roles-permissions-summary";
import { useDebounce } from "@/hooks/use-debounce";
import { Skeleton } from "@/components/ui/skeleton";

export default function RolesPermissionsList() {
  const [activeTab, setActiveTab] = useState("admins");
  const [isAdminDialogOpen, setIsAdminDialogOpen] = useState(false);
  const [editingAdminId, setEditingAdminId] = useState<string | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<{ id: string; status: string } | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null);

  // Role management state
  const [isRoleDialogOpen, setIsRoleDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<any | null>(null);
  const [roleRemoveTarget, setRoleRemoveTarget] = useState<{ id: string; name: string } | null>(null);

  // Permission management state
  const [isPermissionDialogOpen, setIsPermissionDialogOpen] = useState(false);
  const [editingPermission, setEditingPermission] = useState<any | null>(null);
  const [permissionRemoveTarget, setPermissionRemoveTarget] = useState<{ id: string; name: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearch = useDebounce(searchQuery, 500);

  // Pagination states
  const [adminPage, setAdminPage] = useState(1);
  const [rolePage, setRolePage] = useState(1);
  const [permissionPage, setPermissionPage] = useState(1);

  const { data: summary } = useRolesPermissionsSummary();
  const { data: adminData, isLoading: adminLoading } = useAdmins({ page: adminPage, perPage: 10, search: debouncedSearch });
  const { data: roleData, isLoading: roleLoading } = useRoles({ page: rolePage, perPage: 10, search: debouncedSearch });
  const { data: permissionData, isLoading: permsLoading } = usePermissions({ page: permissionPage, perPage: 10, search: debouncedSearch });

  const handleAdd = () => {
    if (activeTab === "admins") {
      setEditingAdminId(null);
      setIsAdminDialogOpen(true);
    } else if (activeTab === "roles") {
      setEditingRole(null);
      setIsRoleDialogOpen(true);
    } else if (activeTab === "permissions") {
      setEditingPermission(null);
      setIsPermissionDialogOpen(true);
    }
  };

  const handleEditAdmin = useCallback((id: string) => {
    setEditingAdminId(id);
    setIsAdminDialogOpen(true);
  }, []);

  const handleSuspendAdmin = useCallback((id: string, status: string) => {
    setSuspendTarget({ id, status });
  }, []);

  const handleRemoveAdmin = useCallback((id: string, name: string) => {
    setRemoveTarget({ id, name });
  }, []);

  // Role handlers
  const handleEditRole = useCallback((role: any) => {
    setEditingRole(role);
    setIsRoleDialogOpen(true);
  }, []);

  const handleRemoveRole = useCallback((id: string, name: string) => {
    setRoleRemoveTarget({ id, name });
  }, []);

  // Permission handlers
  const handleEditPermission = useCallback((permission: any) => {
    setEditingPermission(permission);
    setIsPermissionDialogOpen(true);
  }, []);

  const handleRemovePermission = useCallback((id: string, name: string) => {
    setPermissionRemoveTarget({ id, name });
  }, []);

  const adminCols = useMemo(
    () => getAdminColumns(handleEditAdmin, handleSuspendAdmin, handleRemoveAdmin),
    [handleEditAdmin, handleSuspendAdmin, handleRemoveAdmin]
  );

  const roleCols = useMemo(
    () => getRoleColumns(handleEditRole, handleRemoveRole),
    [handleEditRole, handleRemoveRole]
  );

  const permissionCols = useMemo(
    () => getPermissionColumns(handleEditPermission, handleRemovePermission),
    [handleEditPermission, handleRemovePermission]
  );

  const adminTable = useDataTableInstance({
    data: adminData?.data || [],
    columns: adminCols,
    getRowId: (row: any) => row.id,
  });

  const roleTable = useDataTableInstance({
    data: roleData?.data || (Array.isArray(roleData) ? roleData : []),
    columns: roleCols,
    getRowId: (row: any) => row.id,
  });

  const permissionTable = useDataTableInstance({
    data: permissionData?.data || (Array.isArray(permissionData) ? permissionData : []),
    columns: permissionCols,
    getRowId: (row: any) => row.id,
  });

  return (
    <div className="flex flex-col gap-6">
      <Tabs defaultValue="admins" value={activeTab} onValueChange={setActiveTab} className="w-full">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <TabsList className="bg-transparent dark:bg-[#1D1F23] border border-[#EAECF0] dark:border-[#1D1F23] h-9 p-0.5 rounded-md gap-1">
            <TabsTrigger
              value="admins"
              className="text-xs px-3 font-medium data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600 data-[state=active]:border-blue-600 border border-transparent rounded-md flex items-center gap-2"
            >
              Admins
              <Badge variant="secondary" className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-100 border-none px-1.5 py-0 h-4 text-[10px]">
                {summary?.admins || 0}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="roles"
              className="text-xs px-3 font-medium data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600 data-[state=active]:border-blue-600 border border-transparent rounded-md flex items-center gap-2"
            >
              Roles
              <Badge variant="secondary" className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-100 border-none px-1.5 py-0 h-4 text-[10px]">
                {summary?.roles || 0}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="permissions"
              className="text-xs px-3 font-medium data-[state=active]:bg-blue-50 data-[state=active]:text-blue-600 data-[state=active]:border-blue-600 border border-transparent rounded-md flex items-center gap-2"
            >
              Permissions
              <Badge variant="secondary" className="bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-100 border-none px-1.5 py-0 h-4 text-[10px]">
                {summary?.permissions || 0}
              </Badge>
            </TabsTrigger>
          </TabsList>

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
            <Button 
              className="h-10 bg-blue-600 hover:bg-blue-700 text-white gap-2"
              onClick={handleAdd}
            >
              <Plus className="h-4 w-4" />
              {activeTab === "admins" ? "Add Admin" : activeTab === "roles" ? "Create Role" : "Add Permission"}
            </Button>
          </div>
        </div>

        <TabsContent value="admins" className="m-0 focus-visible:outline-none">
          <div className="flex flex-col gap-4">
            <div className="overflow-hidden rounded-lg border border-[#EAECF0] dark:border-[#1D1F23] bg-white dark:bg-[#1D1F23]">
              {adminLoading ? (
                <div className="p-8 flex flex-col gap-4">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : (
                <DataTable table={adminTable} columns={adminCols} />
              )}
            </div>
            {adminData?.meta && adminData.meta.lastPage > 1 && (
              <div className="flex justify-center">
                <Pagination>
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious 
                        href="#" 
                        onClick={(e: React.MouseEvent) => { e.preventDefault(); if (adminPage > 1) setAdminPage(p => p - 1); }}
                        className={adminPage <= 1 ? "pointer-events-none opacity-50" : ""}
                      />
                    </PaginationItem>
                    {Array.from({ length: adminData.meta.lastPage }, (_, i) => i + 1).map(p => (
                      <PaginationItem key={p}>
                        <PaginationLink href="#" isActive={p === adminPage} onClick={(e: React.MouseEvent) => { e.preventDefault(); setAdminPage(p); }}>
                          {p}
                        </PaginationLink>
                      </PaginationItem>
                    ))}
                    <PaginationItem>
                      <PaginationNext 
                        href="#" 
                        onClick={(e: React.MouseEvent) => { e.preventDefault(); if (adminPage < adminData.meta.lastPage) setAdminPage(p => p + 1); }}
                        className={adminPage >= adminData.meta.lastPage ? "pointer-events-none opacity-50" : ""}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="roles" className="m-0 focus-visible:outline-none">
          <div className="flex flex-col gap-4">
            <div className="overflow-hidden rounded-lg border border-[#EAECF0] dark:border-[#1D1F23] bg-white dark:bg-[#1D1F23]">
              {roleLoading ? (
                <div className="p-8 flex flex-col gap-4">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : (
                <DataTable table={roleTable} columns={roleCols} />
              )}
            </div>
            {roleData?.meta && roleData.meta.lastPage > 1 && (
              <div className="flex justify-center">
                <Pagination>
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious 
                        href="#" 
                        onClick={(e: React.MouseEvent) => { e.preventDefault(); if (rolePage > 1) setRolePage(p => p - 1); }}
                        className={rolePage <= 1 ? "pointer-events-none opacity-50" : ""}
                      />
                    </PaginationItem>
                    {Array.from({ length: roleData.meta.lastPage }, (_, i) => i + 1).map(p => (
                      <PaginationItem key={p}>
                        <PaginationLink href="#" isActive={p === rolePage} onClick={(e: React.MouseEvent) => { e.preventDefault(); setRolePage(p); }}>
                          {p}
                        </PaginationLink>
                      </PaginationItem>
                    ))}
                    <PaginationItem>
                      <PaginationNext 
                        href="#" 
                        onClick={(e: React.MouseEvent) => { e.preventDefault(); if (rolePage < roleData.meta.lastPage) setRolePage(p => p + 1); }}
                        className={rolePage >= roleData.meta.lastPage ? "pointer-events-none opacity-50" : ""}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="permissions" className="m-0 focus-visible:outline-none">
          <div className="flex flex-col gap-4">
            <div className="overflow-hidden rounded-lg border border-[#EAECF0] dark:border-[#1D1F23] bg-white dark:bg-[#1D1F23]">
              {permsLoading ? (
                <div className="p-8 flex flex-col gap-4">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : (
                <DataTable table={permissionTable} columns={permissionCols} />
              )}
            </div>
            {permissionData?.meta && permissionData.meta.lastPage > 1 && (
              <div className="flex justify-center">
                <Pagination>
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious 
                        href="#" 
                        onClick={(e: React.MouseEvent) => { e.preventDefault(); if (permissionPage > 1) setPermissionPage(p => p - 1); }}
                        className={permissionPage <= 1 ? "pointer-events-none opacity-50" : ""}
                      />
                    </PaginationItem>
                    {Array.from({ length: permissionData.meta.lastPage }, (_, i) => i + 1).map(p => (
                      <PaginationItem key={p}>
                        <PaginationLink href="#" isActive={p === permissionPage} onClick={(e: React.MouseEvent) => { e.preventDefault(); setPermissionPage(p); }}>
                          {p}
                        </PaginationLink>
                      </PaginationItem>
                    ))}
                    <PaginationItem>
                      <PaginationNext 
                        href="#" 
                        onClick={(e: React.MouseEvent) => { e.preventDefault(); if (permissionPage < permissionData.meta.lastPage) setPermissionPage(p => p + 1); }}
                        className={permissionPage >= permissionData.meta.lastPage ? "pointer-events-none opacity-50" : ""}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <AdminDialog 
        open={isAdminDialogOpen} 
        onOpenChange={setIsAdminDialogOpen} 
        adminId={editingAdminId}
      />

      <SuspendAdminDialog
        open={!!suspendTarget}
        onOpenChange={(open) => !open && setSuspendTarget(null)}
        adminId={suspendTarget?.id || null}
        currentStatus={suspendTarget?.status || null}
      />

      <RemoveAdminDialog
        open={!!removeTarget}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
        adminId={removeTarget?.id || null}
        adminName={removeTarget?.name || null}
      />

      <RoleDialog
        open={isRoleDialogOpen}
        onOpenChange={setIsRoleDialogOpen}
        roleId={editingRole?.id || null}
        initialData={editingRole}
      />

      <RoleDeleteDialog
        open={!!roleRemoveTarget}
        onOpenChange={(open) => !open && setRoleRemoveTarget(null)}
        roleId={roleRemoveTarget?.id || null}
        roleName={roleRemoveTarget?.name || null}
      />

      <PermissionDialog
        open={isPermissionDialogOpen}
        onOpenChange={setIsPermissionDialogOpen}
        permission={editingPermission}
      />

      <PermissionDeleteDialog
        open={!!permissionRemoveTarget}
        onOpenChange={(open) => !open && setPermissionRemoveTarget(null)}
        permissionId={permissionRemoveTarget?.id || null}
        permissionName={permissionRemoveTarget?.name || null}
      />
    </div>
  );
}
