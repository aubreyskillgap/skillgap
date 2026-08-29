'use client';

import { OverviewCards } from './_components/overview-cards';
import { CategoryTable } from './_components/category-table';
import { CategoryTreeView } from './_components/category-tree-view';
import { Button } from '@/components/ui/button';
import { Plus, List, Network } from 'lucide-react';
import { useState } from 'react';
import { CategoryFormDialog } from './_components/category-form-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCategoryStats, useCategories } from '@/hooks/api/queries/use-categories';
import { CategoriesSkeleton } from './_components/categories-skeleton';

export default function CategoriesPage() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const { isLoading: isStatsLoading } = useCategoryStats();
  const { isLoading: isCategoriesLoading } = useCategories();

  if (isStatsLoading || isCategoriesLoading) {
    return <CategoriesSkeleton />;
  }

  return (
    <div className="@container/main flex flex-col gap-4 md:gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Categories</h2>
          <p className="text-muted-foreground">
            Manage your game categories, hierarchies, and activity statistics.
          </p>
        </div>
      </div>

      <OverviewCards />
      
      <Tabs defaultValue="table" className="w-full">
        <div className="flex items-center justify-between mb-4">
          <TabsList>
            <TabsTrigger value="table" className="flex items-center gap-2">
              <List className="h-4 w-4" />
              Table View
            </TabsTrigger>
            <TabsTrigger value="tree" className="flex items-center gap-2">
              <Network className="h-4 w-4" />
              Category Tree
            </TabsTrigger>
          </TabsList>
          <Button onClick={() => setIsCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            New Category
          </Button>
        </div>
        
        <TabsContent value="table" className="mt-0 space-y-4">
          <CategoryTable />
        </TabsContent>
        
        <TabsContent value="tree" className="mt-0">
          <CategoryTreeView />
        </TabsContent>
      </Tabs>

      <CategoryFormDialog 
        open={isCreateOpen} 
        onOpenChange={setIsCreateOpen} 
      />
    </div>
  );
}
