"use client";

import { useEffect, useMemo, useCallback, memo } from "react";
import { useForm, useWatch, type SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormControl,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { usePermissions } from "@/hooks/api/queries/use-permissions";
import { useCreateRole, useUpdateRole } from "@/hooks/api/queries/use-roles";

const roleFormSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  permissions: z.array(z.string()),
});

type RoleFormValues = z.infer<typeof roleFormSchema>;

interface RoleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roleId?: string | null;
  initialData?: any;
}

export function RoleDialog({
  open,
  onOpenChange,
  roleId,
  initialData,
}: RoleDialogProps) {
  const isEditing = !!roleId;

  const permissionsParams = useMemo(() => ({ perPage: 50 }), []);
  const { data: permissionsData, isLoading: permsLoading } = usePermissions(permissionsParams);

  const createRole = useCreateRole();
  const updateRole = useUpdateRole();

  const form = useForm<RoleFormValues>({
    resolver: zodResolver(roleFormSchema),
    defaultValues: {
      name: "",
      description: "",
      permissions: [],
    },
  });

  // REMOVED useWatch from here to prevent full dialog re-renders
  // on every checkbox toggle. Individual PermissionGroups will watch.

  useEffect(() => {
    if (!open) return;

    if (isEditing && initialData) {
      form.reset({
        name: initialData.name,
        description: initialData.description || "",
        permissions: initialData.permissions || [],
      });
    } else {
      form.reset({
        name: "",
        description: "",
        permissions: [],
      });
    }
  }, [open, isEditing, initialData, form]);

  const groupedPermissions = useMemo(() => {
    if (!permissionsData?.data) return {};

    const groups: Record<string, any[]> = {};
    permissionsData.data.forEach((perm: any) => {
      const module = perm.module || "General";
      if (!groups[module]) groups[module] = [];
      groups[module].push(perm);
    });

    return groups;
  }, [permissionsData]);

  const toggleModulePermissions = useCallback(
    (perms: any[]) => {
      const current = form.getValues("permissions") || [];
      const names = perms.map((p) => p.name);
      const allSelected = names.every((name) => current.includes(name));

      let newPermissions: string[];
      if (allSelected) {
        newPermissions = current.filter((p) => !names.includes(p));
      } else {
        newPermissions = Array.from(new Set([...current, ...names]));
      }
      
      form.setValue("permissions", newPermissions, { 
        shouldDirty: true,
        shouldValidate: true 
      });
    },
    [form]
  );

  const onSubmit: SubmitHandler<RoleFormValues> = async (values) => {
    try {
      if (isEditing && roleId) {
        await updateRole.mutateAsync({ id: roleId, ...values });
        toast.success("Role Updated");
      } else {
        await createRole.mutateAsync(values);
        toast.success("Role Created");
      }
      onOpenChange(false);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Something went wrong");
    }
  };

  const isLoading = createRole.isPending || updateRole.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Role" : "Create New Role"}
          </DialogTitle>
          <DialogDescription>
            Manage role and assign its permissions.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col flex-1 space-y-6 overflow-hidden"
          >
            <div className="space-y-4 pr-1">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Role Name</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="editor" 
                        {...field} 
                        disabled={isEditing && ["admin", "super admin", "user"].includes(initialData?.name?.toLowerCase())}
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
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="What is this role for?" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="flex-1 flex flex-col space-y-3 min-h-0 overflow-hidden">
              <FormLabel>Permissions</FormLabel>

              <ScrollArea className="border h-[40dvh] rounded-md p-4">
                {permsLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="animate-spin" />
                  </div>
                ) : (
                  Object.entries(groupedPermissions).map(
                    ([module, perms]: any) => (
                      <PermissionGroup
                        key={module}
                        module={module}
                        perms={perms}
                        onToggleModule={toggleModulePermissions}
                        form={form}
                      />
                    )
                  )
                )}
              </ScrollArea>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>

              <Button type="submit" disabled={isLoading}>
                {isLoading && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {isEditing ? "Save Changes" : "Create Role"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function PermissionGroup({
  module,
  perms,
  onToggleModule,
  form,
}: {
  module: string;
  perms: any[];
  onToggleModule: (perms: any[]) => void;
  form: any;
}) {
  const selectedPermissions = useWatch({
    control: form.control,
    name: "permissions",
  }) || [];

  const modulePermissionNames = useMemo(
    () => perms.map((p: any) => p.name),
    [perms]
  );

  const { allSelected, someSelected } = useMemo(() => {
    const selectedInModule = modulePermissionNames.filter((name: string) =>
      selectedPermissions.includes(name)
    );
    const all = selectedInModule.length === modulePermissionNames.length && modulePermissionNames.length > 0;
    const some = !all && selectedInModule.length > 0;
    return { allSelected: all, someSelected: some };
  }, [modulePermissionNames, selectedPermissions]);

  // Native indeterminate must be set via ref
  const headerCheckboxRef = useCallback(
    (el: HTMLInputElement | null) => {
      if (el) {
        el.indeterminate = someSelected;
      }
    },
    [someSelected]
  );

  return (
    <div className="space-y-3 mb-6">
      <div
        className="flex items-center gap-2 cursor-pointer sticky top-0 bg-background py-1 z-10 group"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleModule(perms);
        }}
      >
        <div className="relative flex items-center justify-center shrink-0">
          <input
            type="checkbox"
            ref={headerCheckboxRef}
            checked={allSelected}
            onChange={() => onToggleModule(perms)}
            onClick={(e) => e.stopPropagation()}
            className="peer appearance-none h-4 w-4 shrink-0 rounded-sm border border-gray-300 dark:border-gray-600 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 checked:bg-primary checked:text-primary-foreground checked:border-primary cursor-pointer transition-colors"
          />
          <svg
            className="pointer-events-none absolute h-3 w-3 text-primary-foreground opacity-0 peer-checked:opacity-100"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <svg
            className="pointer-events-none absolute h-2.5 w-2.5 text-primary-foreground opacity-0 peer-indeterminate:opacity-100"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </div>
        <h4 className="text-sm font-semibold group-hover:text-primary transition-colors">
          {module}
        </h4>
      </div>

      <div className="grid grid-cols-2 gap-3 pl-2">
        {perms.map((perm: any) => {
          const checked = selectedPermissions.includes(perm.name);
          return (
            <label
              key={perm.id}
              className="flex items-center space-x-2 cursor-pointer"
            >
              <div className="relative flex items-center justify-center shrink-0">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    const current = Array.isArray(selectedPermissions) ? selectedPermissions : [];
                    const newPerms = checked
                      ? current.filter((p: string) => p !== perm.name)
                      : [...current, perm.name];
                      
                    form.setValue("permissions", newPerms, {
                      shouldDirty: true,
                      shouldValidate: true
                    });
                  }}
                  className="peer appearance-none h-4 w-4 shrink-0 rounded-sm border border-gray-300 dark:border-gray-600 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 checked:bg-primary checked:text-primary-foreground checked:border-primary cursor-pointer transition-colors"
                />
                <svg
                  className="pointer-events-none absolute h-3 w-3 text-primary-foreground opacity-0 peer-checked:opacity-100"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
              <span className="text-xs font-normal">{perm.name}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
