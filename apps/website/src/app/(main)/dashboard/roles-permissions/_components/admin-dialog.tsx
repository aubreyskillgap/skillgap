"use client";

import * as React from "react";
import { useForm, SubmitHandler, UseFormReturn } from "react-hook-form";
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
import { 
  Form, 
  FormControl, 
  FormField, 
  FormItem, 
  FormLabel, 
  FormMessage 
} from "@/components/ui/form";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { createAdminSchema } from "./schema";
import { useRoles } from "@/hooks/api/queries/use-roles";
import { usePermissions } from "@/hooks/api/queries/use-permissions";
import { useCreateAdminInvite } from "@/hooks/api/queries/use-admin-invites";
import { useAdminById, useUpdateAdmin } from "@/hooks/api/queries/use-admins";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";

interface AdminDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adminId?: string | null;
}

type CreateAdminFormValues = z.infer<typeof createAdminSchema>;

export function AdminDialog({
  open,
  onOpenChange,
  adminId,
}: AdminDialogProps) {
  const { data: rolesData, isLoading: rolesLoading } = useRoles({ perPage: 50 });
  const { data: permissionsData, isLoading: permsLoading } = usePermissions({ perPage: 50 });
  
  const roles = rolesData?.data;
  const permissions = permissionsData?.data;
  
  // Use hooks conditionally (or pass disabled)
  const { data: adminDetail, isLoading: adminDetailLoading } = useAdminById(adminId || "");
  
  const createInviteMutation = useCreateAdminInvite();
  const updateAdminMutation = useUpdateAdmin();

  const form: UseFormReturn<CreateAdminFormValues> = useForm<CreateAdminFormValues>({
    resolver: zodResolver(createAdminSchema) as any,
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      roleName: "",
      permissionNames: [],
      resetPassword: false,
      password: "",
      confirmPassword: "",
    },
  });

  const isEditing = !!adminId;
  const title = isEditing ? "Edit Admin" : "Add New Admin";

  React.useEffect(() => {
    if (open) {
      if (isEditing && adminDetail) {
        form.reset({
          firstName: adminDetail.firstName || "",
          lastName: adminDetail.lastName || "",
          email: adminDetail.email || "",
          roleName: adminDetail.roleName || "",
          permissionNames: adminDetail.permissionNames || [],
          resetPassword: false,
          password: "",
          confirmPassword: "",
        });
      } else if (!isEditing) {
        form.reset({
          firstName: "",
          lastName: "",
          email: "",
          roleName: "",
          permissionNames: [],
          resetPassword: false,
          password: "",
          confirmPassword: "",
        });
      }
    }
  }, [open, isEditing, adminDetail, form]);

  const selectedRole = form.watch("roleName");

  // Handle Role-based Permissions logic
  React.useEffect(() => {
    if (selectedRole && Array.isArray(roles)) {
      const role = roles.find((r: any) => r.name.toLowerCase() === selectedRole.toLowerCase());
      if (role && Array.isArray(role.permissions)) {
        form.setValue("permissionNames", role.permissions);
      } else if (selectedRole.toLowerCase() === "super admin" && Array.isArray(permissions)) {
        // Fallback for super admin to ensure they have all permissions
        const allPermNames = permissions.map((p: any) => p.name);
        form.setValue("permissionNames", allPermNames);
      }
    }
  }, [selectedRole, roles, permissions, form]);

  const onSubmit: SubmitHandler<CreateAdminFormValues> = async (values) => {
    try {
      if (isEditing && adminId) {
        const updateData: any = { ...values };
        if (!values.resetPassword) {
          delete updateData.resetPassword;
          delete updateData.password;
          delete updateData.confirmPassword;
        }
        await updateAdminMutation.mutateAsync({ id: adminId, data: updateData });
        toast.success("Admin updated successfully");
      } else {
        const { resetPassword, password, confirmPassword, ...inviteData } = values;
        await createInviteMutation.mutateAsync(inviteData);
        toast.success("Invitation sent successfully");
      }
      form.reset();
      onOpenChange(false);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || (isEditing ? "Failed to update admin" : "Failed to send invitation"));
    }
  };

  const isSuperAdmin = selectedRole?.toLowerCase() === "super admin";
  const isPending = createInviteMutation.isPending || updateAdminMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] flex flex-col dark:bg-[#0D0E10] border-none shadow-lg p-0 overflow-hidden">
        <DialogHeader className="px-6 py-4 border-b border-[#EAECF0] dark:border-[#1D1F23]">
          <DialogTitle className="text-xl font-bold text-alpha">{title}</DialogTitle>
        </DialogHeader>
        
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col flex-1 overflow-hidden">
            <div className="px-6 py-4">
              {isEditing && adminDetailLoading ? (
                <div className="flex flex-col items-center justify-center min-h-[500px] gap-3">
                  <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                  <p className="text-sm text-beta">Loading admin details...</p>
                </div>
              ) : (
              <div className="grid gap-4 h-full">
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="firstName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-beta">First Name</FormLabel>
                        <FormControl>
                          <Input placeholder="John" className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="lastName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-beta">Last Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Doe" className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-beta">Email Address</FormLabel>
                      <FormControl>
                        <Input type="email" placeholder="john@example.com" disabled={isEditing || adminDetailLoading} className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="roleName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-beta">Assign Role</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        defaultValue={field.value}
                        disabled={rolesLoading}
                      >
                        <FormControl>
                          <SelectTrigger className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23] w-full">
                            <SelectValue placeholder={rolesLoading ? "Loading roles..." : "Select a role"} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {Array.isArray(roles) && roles
                            .filter((role: any) => role.name.toLowerCase() !== "user")
                            .map((role: any) => (
                              <SelectItem key={role.id} value={role.name}>
                                {role.name.charAt(0).toUpperCase() + role.name.slice(1)}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <ScrollArea className="space-y-3 h-[30dvh]">
                  <Label className="text-beta">Permissions</Label>
                  <div className="grid grid-cols-1 gap-2 bg-gray-50 dark:bg-[#1D1F23]/50 p-3 rounded-lg border border-[#EAECF0] dark:border-[#1D1F23]">
                    {permsLoading ? (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Loading permissions...
                      </div>
                    ) : (
                      Array.isArray(permissions) && permissions.map((permission: any) => (
                        <FormField
                          key={permission.id}
                          control={form.control}
                          name="permissionNames"
                          render={({ field }) => {
                            return (
                              <FormItem
                                key={permission.id}
                                className="flex flex-row items-start space-x-3 space-y-0"
                              >
                                <FormControl>
                                  <Checkbox
                                    checked={field.value?.includes(permission.name)}
                                    disabled={true}
                                  />
                                </FormControl>
                                <div className="space-y-0.5">
                                  <FormLabel className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                                    {permission.name}
                                  </FormLabel>
                                  {permission.description && (
                                    <p className="text-[10px] text-muted-foreground">
                                      {permission.description}
                                    </p>
                                  )}
                                </div>
                              </FormItem>
                            );
                          }}
                        />
                      ))
                    )}
                  </div>
                </ScrollArea>

                {isEditing && adminDetail?.status !== 'Pending' && (
                  <div className="space-y-4 pt-4 border-t border-[#EAECF0] dark:border-[#1D1F23]">
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <Label className="text-base text-alpha font-medium">Reset Password</Label>
                        <p className="text-xs text-beta">Update the admin's password</p>
                      </div>
                      <FormField
                        control={form.control}
                        name="resetPassword"
                        render={({ field }) => (
                          <FormControl>
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                          </FormControl>
                        )}
                      />
                    </div>
                    {form.watch("resetPassword") && (
                      <div className="grid grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="password"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-beta">New Password</FormLabel>
                              <FormControl>
                                <Input type="password" placeholder="••••••••" className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="confirmPassword"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-beta">Confirm Password</FormLabel>
                              <FormControl>
                                <Input type="password" placeholder="••••••••" className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
              )}
            </div>

            <DialogFooter className="px-6 py-4 border-t border-[#EAECF0] dark:border-[#1D1F23] gap-2">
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
                className="bg-blue-600 hover:bg-blue-700 text-white"
                disabled={isPending || (isEditing && adminDetailLoading)}
              >
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  isEditing ? "Save Changes" : "Add Admin"
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
