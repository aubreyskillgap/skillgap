'use client';

import { useCategoryStats } from '@/hooks/api/queries/use-categories';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  FolderTree, 
  Gamepad2, 
  Users, 
  Trophy, 
  Globe, 
  MapPin, 
  Layers 
} from 'lucide-react';

export function OverviewCards() {
  const { data: stats, isLoading } = useCategoryStats();

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <Skeleton className="h-4 w-[100px]" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-[60px]" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const items = [
    {
      title: 'Total Categories',
      value: stats?.totalCategories ?? 0,
      icon: Layers,
      description: 'Total active categories',
    },
    {
      title: 'Parent Categories',
      value: stats?.parentCategories ?? 0,
      icon: FolderTree,
      description: 'Top-level domains',
    },
    {
      title: 'Subcategories',
      value: stats?.subcategories ?? 0,
      icon: Gamepad2,
      description: 'Leaf-level categories',
    },
    {
      title: 'With Contests',
      value: stats?.categoriesWithContests ?? 0,
      icon: Trophy,
      description: 'Categories having contests',
    },
    {
      title: 'Online Mode',
      value: stats?.onlineCategories ?? 0,
      icon: Globe,
      description: 'Online-only matches',
    },
    {
      title: 'Offline Mode',
      value: stats?.offlineCategories ?? 0,
      icon: MapPin,
      description: 'In-person events',
    },
    {
      title: 'Team-Based',
      value: stats?.teamBasedCategories ?? 0,
      icon: Users,
      description: 'Multi-player categories',
    },
    {
      title: 'Active Users',
      value: stats?.categoriesWithUsers ?? 0,
      icon: Users,
      description: 'User-preferred categories',
    },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <Card key={item.title}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{item.title}</CardTitle>
            <item.icon className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{item.value}</div>
            <p className="text-xs text-muted-foreground">{item.description}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
