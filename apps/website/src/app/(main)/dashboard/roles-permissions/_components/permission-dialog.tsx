"use client";

import * as React from "react";
import { useForm, SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { 
  Form, 
  FormControl, 
  FormField, 
  FormItem, 
  FormLabel, 
  FormMessage 
} from "@/components/ui/form";
import { useCreatePermission, useUpdatePermission } from "@/hooks/api/queries/use-permissions";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

const permissionFormSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  description: z.string().optional(),
  module: z.string().min(2, "Module name is too short"),
});

type PermissionFormValues = z.infer<typeof permissionFormSchema>;

interface PermissionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  permission?: any | null;
}

export function PermissionDialog({
  open,
  onOpenChange,
  permission,
}: PermissionDialogProps) {
  const createMutation = useCreatePermission();
  const updateMutation = useUpdatePermission();

  const form = useForm<PermissionFormValues>({
    resolver: zodResolver(permissionFormSchema),
    defaultValues: {
      name: "",
      description: "",
      module: "",
    },
  });

  const isEditing = !!permission;
  const title = isEditing ? "Edit Permission" : "Add New Permission";

  React.useEffect(() => {
    if (open) {
      if (isEditing && permission) {
        form.reset({
          name: permission.name || "",
          description: permission.description || "",
          module: permission.module || "",
        });
      } else {
        form.reset({
          name: "",
          description: "",
          module: "",
        });
      }
    }
  }, [open, isEditing, permission, form]);

  const onSubmit: SubmitHandler<PermissionFormValues> = async (values) => {
    try {
      if (isEditing && permission.id) {
        await updateMutation.mutateAsync({ id: permission.id, data: values });
        toast.success("Permission updated successfully");
      } else {
        await createMutation.mutateAsync(values);
        toast.success("Permission created successfully");
      }
      onOpenChange(false);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || (isEditing ? "Failed to update permission" : "Failed to create permission"));
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[450px] dark:bg-[#0D0E10] border-none shadow-lg p-0 overflow-hidden">
        <DialogHeader className="px-6 py-4 border-b border-[#EAECF0] dark:border-[#1D1F23]">
          <DialogTitle className="text-xl font-bold text-alpha">{title}</DialogTitle>
        </DialogHeader>
        
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="px-6 py-4 space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-beta">Permission Name</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g. manage players" 
                      className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]" 
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="module"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-beta">Module</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g. Users" 
                      className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]" 
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-beta">Description</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Briefly describe what this permission allows" 
                      className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23] resize-none h-24" 
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="pt-4 border-t border-[#EAECF0] dark:border-[#1D1F23] -mx-6 px-6">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => onOpenChange(false)}
                className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                className="bg-blue-600 hover:bg-blue-700 text-white min-w-[100px]"
                disabled={isPending}
              >
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  isEditing ? "Save Changes" : "Create Permission"
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
