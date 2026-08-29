'use client';

import * as React from 'react';
import { useCategoryTree, useDeleteCategory } from '@/hooks/api/queries/use-categories';
import { Category } from '@/types/category';
import { 
  ChevronRight, 
  ChevronDown, 
  Folder, 
  FolderOpen, 
  Pencil, 
  Trash2,
  MoreVertical 
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { CategoryFormDialog } from './category-form-dialog';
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

interface TreeNodeProps {
  category: Category;
  level: number;
  onEdit: (category: Category) => void;
  onDelete: (id: string) => void;
}

const TreeNode = ({ category, level, onEdit, onDelete }: TreeNodeProps) => {
  const [isOpen, setIsOpen] = React.useState(level < 1); // Auto-expand first level
  const hasChildren = category.children && category.children.length > 0;

  // Different colors for different depth levels
  const levelColors = [
    'border-primary/40 bg-primary/5',      // Level 0 (root)
    'border-blue-400/40 bg-blue-50/50 dark:bg-blue-950/20',    // Level 1
    'border-emerald-400/40 bg-emerald-50/50 dark:bg-emerald-950/20', // Level 2
  ];

  const levelBadgeColors = [
    'bg-primary/10 text-primary',
    'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300',
  ];

  return (
    <div className="select-none">
      <div 
        className={cn(
          "flex items-center gap-2 rounded-md px-3 py-2 hover:bg-accent/50 group transition-colors",
          level > 0 && "ml-6 border-l-2 pl-4",
          levelColors[Math.min(level, 2)]
        )}
      >
        <div 
          className="flex flex-1 items-center gap-2 cursor-pointer"
          onClick={() => hasChildren && setIsOpen(!isOpen)}
        >
          {/* Expand/Collapse indicator */}
          {hasChildren ? (
            <button className="p-0.5 rounded hover:bg-accent">
              {isOpen ? (
                <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform" />
              ) : (
                <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform" />
              )}
            </button>
          ) : (
            <div className="w-5 flex justify-center">
              <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/30" />
            </div>
          )}
          
          {/* Folder icon */}
          {hasChildren ? (
            isOpen ? (
              <FolderOpen className="h-4 w-4 text-primary shrink-0" />
            ) : (
              <Folder className="h-4 w-4 text-primary shrink-0" />
            )
          ) : (
            <div className="h-4 w-4 border-2 border-muted-foreground/20 rounded-sm shrink-0" />
          )}
          
          {/* Category name */}
          <span className="text-sm font-medium">{category.name}</span>
          
          {/* Contest count */}
          {category._count && category._count.contests > 0 && (
            <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full">
              {category._count.contests} contests
            </span>
          )}
          
          {/* Children count if collapsed */}
          {hasChildren && !isOpen && (
            <span className="text-[10px] text-muted-foreground italic">
              ({category.children!.length} subcategories)
            </span>
          )}
        </div>

        <div className="opacity-0 group-hover:opacity-100 transition-opacity">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7">
                <MoreVertical className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onEdit(category)}>
                <Pencil className="mr-2 h-3.5 w-3.5" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem 
                className="text-destructive focus:text-destructive"
                onClick={() => onDelete(category.id)}
              >
                <Trash2 className="mr-2 h-3.5 w-3.5" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {hasChildren && isOpen && (
        <div className="mt-1 space-y-1">
          {category.children!.map((child) => (
            <TreeNode 
              key={child.id} 
              category={child} 
              level={level + 1} 
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export function CategoryTreeView() {
  const { data: tree, isLoading } = useCategoryTree();
  const deleteMutation = useDeleteCategory();
  
  const [editingCategory, setEditingCategory] = React.useState<Category | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    );
  }

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await deleteMutation.mutateAsync(deletingId);
      setDeletingId(null);
    } catch (error) {}
  };

  return (
    <div className="rounded-lg border bg-card p-4 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Category Explorer</h3>
      </div>
      
      <div className="space-y-1">
        {tree?.length ? (
          tree.map((category) => (
            <TreeNode 
              key={category.id} 
              category={category} 
              level={0} 
              onEdit={setEditingCategory}
              onDelete={setDeletingId}
            />
          ))
        ) : (
          <div className="py-8 text-center text-sm text-muted-foreground">
            No categories found. Start by creating one.
          </div>
        )}
      </div>

      <CategoryFormDialog 
        open={!!editingCategory} 
        onOpenChange={(open: boolean) => !open && setEditingCategory(null)}
        category={editingCategory || undefined}
      />

      <AlertDialog open={!!deletingId} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete category?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the category. Ensure it has no active contests or children before proceeding.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
