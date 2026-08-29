"use client";

import { useRequirePermission } from "@/hooks/use-require-permission";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

export function PermissionGate({ children }: { children: React.ReactNode }) {
  const { hasAccess, isLoading, isAdmin } = useRequirePermission();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (isLoading) return;

    if (!isAdmin) {
      router.push("/unauthorized");
      return;
    }

    if (!hasAccess && pathname !== "/dashboard") {
      toast.error("Access Denied", {
        description: "You do not have the required permissions to view this page.",
      });
      router.push("/dashboard");
    }
  }, [hasAccess, isLoading, isAdmin, router, pathname]);

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Double check condition during render to prevent flash of unauthorized content
  if (!isAdmin || (!hasAccess && pathname !== "/dashboard")) {
    return null; 
  }

  return <>{children}</>;
}
