'use client';

import { usePathname } from 'next/navigation';
import { useCurrentUser } from '@/hooks/api/queries/use-current-user';
import { sidebarItems, NavGroup, NavMainItem } from '@/navigation/sidebar/sidebar-items';

const getRequiredPermissionsForPath = (path: string): string[] | null => {
  let bestMatch: any = null;
  let maxLen = 0;

  for (const group of sidebarItems) {
    for (const item of group.items) {
      if (item.url && path.startsWith(item.url)) {
        if (item.url.length > maxLen) {
          bestMatch = item;
          maxLen = item.url.length;
        }
      }
      
      if (item.subItems) {
        for (const sub of item.subItems) {
          if (sub.url && path.startsWith(sub.url)) {
            if (sub.url.length > maxLen) {
              bestMatch = sub;
              maxLen = sub.url.length;
            }
          }
        }
      }
    }
  }

  if (bestMatch?.requiredPermissions) {
    return Array.isArray(bestMatch.requiredPermissions) 
      ? bestMatch.requiredPermissions 
      : [bestMatch.requiredPermissions];
  }

  return null; // Route not found in sidebar or has no specific permissions
};

export function useRequirePermission() {
  const pathname = usePathname();
  const { data: user, isLoading } = useCurrentUser();

  // If loading, assume true to wait for data
  if (isLoading || !user) return { hasAccess: true, isLoading, isAdmin: true };

  // Check if they still have an administrative role
  const isStillAdmin = user.roles?.some((role: any) => {
    const roleName = typeof role === 'string' ? role : role.name || role.role?.name;
    return roleName !== 'user';
  });

  // Check if they are super admin
  const isSuperAdmin = user.roles?.some((role: any) => {
    const roleName = typeof role === 'string' ? role : role.name || role.role?.name;
    return roleName === 'super admin';
  });

  // Determine required permissions for this route
  const requiredPermissions = getRequiredPermissionsForPath(pathname);

  // Default grants
  if (!isStillAdmin) return { hasAccess: false, isLoading, isAdmin: false };
  if (isSuperAdmin) return { hasAccess: true, isLoading, isAdmin: true };
  if (!requiredPermissions || requiredPermissions.length === 0) return { hasAccess: true, isLoading, isAdmin: true };

  // Check user permissions against required
  const userPermissions = user.permissions?.map((p: any) => 
    typeof p === 'string' ? p : p.name || p.permission?.name
  ) || [];

  const hasAccess = requiredPermissions.some(req => userPermissions.includes(req));

  return { hasAccess, isLoading, isAdmin: true };
}
