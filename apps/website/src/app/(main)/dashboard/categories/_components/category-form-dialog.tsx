'use client';

import * as React from 'react';
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { 
  useCreateCategory, 
  useUpdateCategory,
  useCategoryTree
} from '@/hooks/api/queries/use-categories';
import { Category, CategoryMode } from '@/types/category';
import { ImagePlus, X, Loader2, ChevronDown } from 'lucide-react';
import { useForm } from 'react-hook-form';

interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category?: Category;
}

export function CategoryFormDialog({ open, onOpenChange, category }: CategoryFormDialogProps) {
  const isEditing = !!category;
  const { data: tree } = useCategoryTree();
  const createMutation = useCreateCategory();
  const updateMutation = useUpdateCategory();
  
  const [selectedImage, setSelectedImage] = React.useState<File | null>(null);
  const [imagePreview, setImagePreview] = React.useState<string | null>(category?.image || null);

  // Flatten the category tree to display all categories with their hierarchy level
  const flattenTree = React.useMemo(() => {
    const result: { category: Category; depth: number }[] = [];
    
    const traverse = (categories: Category[] | undefined, depth: number) => {
      if (!categories) return;
      for (const cat of categories) {
        // Skip the category being edited (can't be its own parent)
        if (cat.id !== category?.id) {
          result.push({ category: cat, depth });
          // Only allow up to depth 2 (so max 3 levels total: root > child > grandchild)
          if (depth < 2) {
            traverse(cat.children, depth + 1);
          }
        }
      }
    };
    
    traverse(tree, 0);
    return result;
  }, [tree, category?.id]);

  const form = useForm({
    defaultValues: {
      name: category?.name || '',
      description: category?.description || '',
      mode: category?.mode || 'offline' as CategoryMode,
      isTeamBased: category?.isTeamBased ?? false,
      parentId: category?.parentId || 'none',
    },
  });

  React.useEffect(() => {
    if (open) {
      if (category) {
        form.reset({
          name: category.name,
          description: category.description || '',
          mode: category.mode,
          isTeamBased: category.isTeamBased,
          parentId: category.parentId || 'none',
        });
        setImagePreview(category.image);
      } else {
        form.reset({
          name: '',
          description: '',
          mode: 'offline',
          isTeamBased: false,
          parentId: 'none',
        });
        setImagePreview(null);
        setSelectedImage(null);
      }
    }
  }, [open, category, form]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    setSelectedImage(null);
    setImagePreview(null);
  };

  const onSubmit = async (values: any) => {
    const data = {
      ...values,
      parentId: values.parentId === 'none' ? undefined : values.parentId,
    };

    try {
      if (isEditing) {
        await updateMutation.mutateAsync({ 
          id: category.id, 
          data, 
          image: selectedImage || undefined 
        });
      } else {
        await createMutation.mutateAsync({ 
          data, 
          image: selectedImage || undefined 
        });
      }
      onOpenChange(false);
    } catch (error) {
      // toast handled in hook
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <DialogHeader>
            <DialogTitle>{isEditing ? 'Edit Category' : 'Create Category'}</DialogTitle>
            <DialogDescription>
              Fill in the details below to {isEditing ? 'update the' : 'create a new'} category.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            {/* Image Upload */}
            <div className="flex flex-col items-center gap-4">
              <div className="relative h-48 w-full overflow-hidden rounded-lg border bg-muted group">
                {imagePreview ? (
                  <>
                    <img 
                      src={imagePreview} 
                      alt="Preview" 
                      className="h-full w-full object-cover" 
                    />
                    <button
                      type="button"
                      onClick={removeImage}
                      className="absolute right-1 top-1 rounded-full bg-destructive p-1 text-destructive-foreground hover:bg-destructive/90"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </>
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <ImagePlus className="h-8 w-8 text-muted-foreground" />
                  </div>
                )}
                <input
                  id="category-image"
                  type="file"
                  accept="image/*"
                  className="absolute inset-0 cursor-pointer opacity-0"
                  onChange={handleImageChange}
                />
              </div>
              <Label htmlFor="category-image" className="cursor-pointer text-sm text-primary hover:underline">
                Upload image
              </Label>
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="name" className="text-right">Name</Label>
              <Input
                id="name"
                className="col-span-3"
                {...form.register('name', { required: true })}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="description" className="text-right">Description</Label>
              <Textarea
                id="description"
                className="col-span-3"
                {...form.register('description')}
              />
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="parent" className="text-right">Parent</Label>
              <div className="col-span-3">
                <Select 
                  value={form.watch('parentId')} 
                  onValueChange={(val) => form.setValue('parentId', val)}
                >
                  <SelectTrigger className='w-full'>
                      <SelectValue placeholder="Select parent (optional)">
                        <span className="truncate">
                          {form.watch('parentId') === 'none' 
                            ? "None (Root Category)" 
                            : (flattenTree.find(item => item.category.id === form.watch('parentId'))?.category.name || "Select parent")}
                        </span>
                      </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None (Root Category)</SelectItem>
                    {flattenTree.map(({ category: cat, depth }) => (
                      <SelectItem key={cat.id} value={cat.id} textValue={cat.name}>
                        {'\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0'.repeat(depth)}{(cat.children && cat.children?.length > 0) ? <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform" /> : <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/30 inline-block mr-1" />} {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="mode" className="text-right">Mode</Label>
              <div className="col-span-3">
                <Select 
                  value={form.watch('mode')} 
                  onValueChange={(val) => form.setValue('mode', val as CategoryMode)}
                >
                  <SelectTrigger className='w-full'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="online">Online</SelectItem>
                    <SelectItem value="offline">Offline</SelectItem>
                    <SelectItem value="both">Both</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="team" className="text-right">Team Based</Label>
              <div className="col-span-3 flex items-center space-x-2">
                <Switch
                  id="team"
                  checked={form.watch('isTeamBased')}
                  onCheckedChange={(checked) => form.setValue('isTeamBased', checked)}
                />
                <span className="text-sm text-muted-foreground italic">
                  {form.watch('isTeamBased') ? 'Requires teams' : 'Solo play'}
                </span>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? 'Save Changes' : 'Create Category'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
