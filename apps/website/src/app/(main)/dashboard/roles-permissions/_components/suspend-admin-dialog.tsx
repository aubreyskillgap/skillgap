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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState, useEffect } from "react";
import { useSuspendAdmin } from "@/hooks/api/queries/use-admins";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

interface SuspendAdminDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adminId: string | null;
  currentStatus: string | null;
}

export function SuspendAdminDialog({
  open,
  onOpenChange,
  adminId,
  currentStatus,
}: SuspendAdminDialogProps) {
  const [reason, setReason] = useState("");
  const isReactivating = currentStatus === "Inactive";
  const { mutate: suspendAdmin, isPending } = useSuspendAdmin();

  useEffect(() => {
    if (!open) {
      setReason("");
    }
  }, [open]);

  const handleConfirm = () => {
    if (!adminId) return;

    suspendAdmin(
      {
        id: adminId,
        status: isReactivating ? "active" : "blocked",
        reason: isReactivating ? undefined : reason,
      },
      {
        onSuccess: (data) => {
          toast.success(data.message || `Admin ${isReactivating ? "reactivated" : "suspended"} successfully`);
          onOpenChange(false);
        },
        onError: (error: any) => {
          toast.error(error?.response?.data?.message || `Failed to ${isReactivating ? "reactivate" : "suspend"} admin`);
        },
      }
    );
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="bg-white dark:bg-[#0D0E10] border-none shadow-xl max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-alpha text-xl font-bold">
            {isReactivating ? "Reactivate" : "Suspend"} Admin?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-beta text-sm mt-2">
            {isReactivating
              ? "This will restore the admin's access to the dashboard. They will be able to log in and perform actions again."
              : "This will immediately restrict the admin's access to the dashboard. All of their active sessions will be terminated."}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {!isReactivating && (
          <div className="py-4 space-y-2">
            <Label htmlFor="reason" className="text-sm font-medium text-alpha">
              Reason (Optional)
            </Label>
            <Input
              id="reason"
              placeholder="e.g. Policy violation, temporary leave..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="bg-[#F9FAFB] dark:bg-[#15161A] border-[#EAECF0] dark:border-[#1D1F23] text-alpha"
            />
          </div>
        )}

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
            className={`flex-1 font-bold ${
              isReactivating
                ? "bg-[#027A48] hover:bg-[#027A48]/90 text-white"
                : "bg-red-600 hover:bg-red-700 text-white"
            }`}
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : null}
            {isReactivating ? "Reactivate" : "Suspend"} Admin
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
