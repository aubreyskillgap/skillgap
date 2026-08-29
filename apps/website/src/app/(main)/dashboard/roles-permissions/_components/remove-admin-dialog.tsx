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
import { useRemoveAdmin } from "@/hooks/api/queries/use-admins";
import { toast } from "sonner";
import { Loader2, AlertTriangle } from "lucide-react";

interface RemoveAdminDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adminId: string | null;
  adminName: string | null;
}

export function RemoveAdminDialog({
  open,
  onOpenChange,
  adminId,
  adminName,
}: RemoveAdminDialogProps) {
  const { mutate: removeAdmin, isPending } = useRemoveAdmin();

  const handleConfirm = () => {
    if (!adminId) return;

    removeAdmin(adminId, {
      onSuccess: (data) => {
        toast.success(data.message || "Admin removed successfully");
        onOpenChange(false);
      },
      onError: (error: any) => {
        toast.error(error?.response?.data?.message || "Failed to remove admin");
      },
    });
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="bg-white dark:bg-[#0D0E10] border-none shadow-xl max-w-md">
        <AlertDialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-full bg-red-100 dark:bg-red-900/30">
              <AlertTriangle className="h-6 w-6 text-red-600 dark:text-red-500" />
            </div>
            <AlertDialogTitle className="text-red-600 dark:text-red-500 text-xl font-bold">
              Remove Admin?
            </AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-beta text-sm mt-2">
            Are you sure you want to remove <span className="font-semibold text-alpha">{adminName || "this admin"}</span>? This action is irreversible. 
            <br /><br />
            The admin will be permanently restricted from accessing the system. Their email will be released, and all associated roles, permissions, and active sessions will be revoked.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter className="mt-6 flex gap-3">
          <AlertDialogCancel className="bg-gray-100 dark:bg-gray-800 border-none text-alpha hover:bg-gray-200 dark:hover:bg-gray-700 flex-1">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleConfirm();
            }}
            disabled={isPending}
            className="flex-1 font-bold bg-red-600 hover:bg-red-700 text-white"
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : "Remove Admin"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
