"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useDeleteRole } from "@/hooks/api/queries/use-roles";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

interface RoleDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roleId: string | null;
  roleName: string | null;
}

export function RoleDeleteDialog({
  open,
  onOpenChange,
  roleId,
  roleName,
}: RoleDeleteDialogProps) {
  const deleteRole = useDeleteRole();

  const handleRemove = async () => {
    if (!roleId) return;

    try {
      await deleteRole.mutateAsync(roleId);
      toast.success("Role Deleted", {
        description: `Role "${roleName}" has been successfully deleted.`,
      });
      onOpenChange(false);
    } catch (error: any) {
      toast.error("Deletion Failed", {
        description: error.response?.data?.message || "An error occurred while deleting the role.",
      });
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete the{" "}
            <span className="font-semibold text-alpha">"{roleName}"</span> role
            and remove it from our servers.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteRole.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleRemove();
            }}
            disabled={deleteRole.isPending}
            className="bg-red-600 hover:bg-red-700 text-white"
          >
            {deleteRole.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Delete Role
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
