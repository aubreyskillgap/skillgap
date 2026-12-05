"use client";

import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, AlertTriangle } from "lucide-react";
import { useDeletePermission } from "@/hooks/api/queries/use-permissions";
import { toast } from "sonner";

interface PermissionDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  permissionId: string | null;
  permissionName: string | null;
  onSuccess?: () => void;
}

export function PermissionDeleteDialog({
  open,
  onOpenChange,
  permissionId,
  permissionName,
  onSuccess,
}: PermissionDeleteDialogProps) {
  const deleteMutation = useDeletePermission();

  const handleDelete = async () => {
    if (!permissionId) return;
    try {
      await deleteMutation.mutateAsync(permissionId);
      toast.success("Permission deleted successfully");
      onOpenChange(false);
      onSuccess?.();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to delete permission");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px] dark:bg-[#0D0E10] border-none shadow-lg">
        <DialogHeader className="flex flex-col items-center gap-2 pt-4">
          <div className="h-12 w-12 rounded-full bg-red-100 dark:bg-red-950/30 flex items-center justify-center">
            <AlertTriangle className="h-6 w-6 text-red-600" />
          </div>
          <DialogTitle className="text-xl font-bold text-alpha">Delete Permission</DialogTitle>
          <DialogDescription className="text-center text-beta">
            Are you sure you want to delete the <span className="font-bold text-alpha">"{permissionName}"</span> permission? This action cannot be undone and may affect roles using this permission.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex flex-col sm:flex-row gap-2 mt-4 bg-transparent border-none">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="flex-1 dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]"
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
            className="flex-1 bg-red-600 hover:bg-red-700 text-white"
          >
            {deleteMutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Deleting...
              </>
            ) : (
              "Delete Permission"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
