'use client';

import * as React from 'react';
import { 
  useCategories, 
  useDeleteCategory 
} from '@/hooks/api/queries/use-categories';
import { 
  ColumnDef, 
  flexRender, 
} from '@tanstack/react-table';
import { Category, CategoryMode } from '@/types/category';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuLabel, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import { 
  MoreHorizontal, 
  Pencil, 
  Trash2, 
  ExternalLink,
  Search
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryFormDialog } from './category-form-dialog';
import { toast } from 'sonner';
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

export function CategoryTable() {
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [limit] = React.useState(10);
  const [editingCategory, setEditingCategory] = React.useState<Category | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const { data, isLoading } = useCategories({ 
    search: search || undefined, 
    page, 
    limit 
  });
  
  const deleteMutation = useDeleteCategory();

  const columns: ColumnDef<Category>[] = [
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          {row.original.image && (
            <img 
              src={row.original.image} 
              alt={row.original.name} 
              className="h-8 w-8 rounded-full object-cover"
            />
          )}
          <span className="font-medium">{row.getValue('name')}</span>
        </div>
      ),
    },
    {
      accessorKey: 'mode',
      header: 'Mode',
      cell: ({ row }) => {
        const mode = row.getValue('mode') as CategoryMode;
        return (
          <div>
            {mode === 'both' ? (
              <Badge className="bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                Both
              </Badge>
            ) : mode === 'online' ? (
              <Badge className="bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300">
                Online
              </Badge>
            ) : (
              <Badge className="bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300">
                Offline
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'isTeamBased',
      header: 'Team Based',
      cell: ({ row }) => (
        <Badge variant={row.original.isTeamBased ? 'default' : 'secondary'}>
          {row.original.isTeamBased ? 'Team' : 'Solo'}
        </Badge>
      ),
    },
    {
      accessorKey: 'parentId',
      header: 'Parent',
      cell: ({ row }) => row.original.parentId ? (
        <div className="flex items-center gap-1 text-muted-foreground text-sm">
          <span>Subcategory</span>
        </div>
      ) : (
        <span className="text-emerald-600 dark:text-emerald-400 font-medium text-sm">Root</span>
      ),
    },
    {
      accessorKey: '_count.contests',
      header: 'Contests',
      cell: ({ row }) => row.original._count?.contests ?? 0,
    },
    {
      id: 'actions',
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => setEditingCategory(row.original)}>
              <Pencil className="mr-2 h-4 w-4" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem 
              className="text-destructive focus:text-destructive"
              onClick={() => setDeletingId(row.original.id)}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await deleteMutation.mutateAsync(deletingId);
      setDeletingId(null);
    } catch (error) {
      // toast already handled in mutation hook
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search categories..."
            className="pl-8"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1); // Reset to first page on search
            }}
          />
        </div>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column, i) => (
                <TableHead key={i}>{typeof column.header === 'string' ? column.header : ''}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {columns.map((_, j) => (
                    <TableCell key={j}><Skeleton className="h-6 w-full" /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : data?.data.length ? (
              data.data.map((category) => (
                <TableRow key={category.id}>
                  {columns.map((column, i) => (
                    <TableCell key={i}>
                      {/* @ts-ignore - flexRender expects context which we simplified here */}
                      {flexRender(column.cell, { row: { original: category, getValue: (key: string) => category[key as keyof Category] } })}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  No categories found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-end space-x-2 py-4">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setPage(p => Math.max(1, p - 1))}
          disabled={page === 1}
        >
          Previous
        </Button>
        <span className="text-sm text-muted-foreground">
          Page {page} of {data?.meta.totalPages || 1}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setPage(p => p + 1)}
          disabled={page >= (data?.meta.totalPages || 1)}
        >
          Next
        </Button>
      </div>

      <CategoryFormDialog 
        open={!!editingCategory} 
        onOpenChange={(open: boolean) => !open && setEditingCategory(null)}
        category={editingCategory || undefined}
      />

      <AlertDialog open={!!deletingId} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete the category
              and remove its data from our servers.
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
