"use client";

import * as React from "react";
import { useForm, SubmitHandler, UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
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
import { useCheckUsername, useCheckPhone } from "@/hooks/api/queries/use-auth-check";
import { useCompleteAdminInvite } from "@/hooks/api/queries/use-admin-invites";
import { toast } from "sonner";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";
import { useDebounce } from "@/hooks/use-debounce";

const completeSignupSchema = z.object({
  firstName: z.string().min(2, "First name is too short"),
  lastName: z.string().min(2, "Last name is too short"),
  username: z.string().min(3, "Username must be at least 3 characters").max(20),
  phone: z.string().min(10, "Invalid phone number"),
  password: z.string().min(8, "Password must be at least 8 characters")
    .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&.])[A-Za-z\d@$!%*?&.]{8,}$/, 
      "Password must contain uppercase, lowercase, number and special character"),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ["confirmPassword"],
});

type CompleteSignupFormValues = z.infer<typeof completeSignupSchema>;

interface CompleteSignupFormProps {
  token: string;
  initialData: {
    email: string;
    firstName: string;
    lastName: string;
    roleName: string;
  };
}

export function CompleteSignupForm({ token, initialData }: CompleteSignupFormProps) {
  const router = useRouter();
  const { setAuthData } = useAuth();
  const completeMutation = useCompleteAdminInvite(token);

  const form: UseFormReturn<CompleteSignupFormValues> = useForm<CompleteSignupFormValues>({
    resolver: zodResolver(completeSignupSchema) as any,
    defaultValues: {
      firstName: initialData.firstName,
      lastName: initialData.lastName,
      username: "",
      phone: "",
      password: "",
      confirmPassword: "",
    },
  });

  const usernameValue = form.watch("username");
  const phoneValue = form.watch("phone");
  
  const debouncedUsername = useDebounce(usernameValue, 500);
  const debouncedPhone = useDebounce(phoneValue, 500);

  const { data: usernameAvailable, isFetching: usernameChecking } = useCheckUsername(debouncedUsername);
  const { data: phoneAvailable, isFetching: phoneChecking } = useCheckPhone(debouncedPhone);

  const onSubmit: SubmitHandler<CompleteSignupFormValues> = async (values) => {
    if (usernameAvailable === false || phoneAvailable === false) {
      toast.error("Please resolve username/phone availability issues");
      return;
    }

    try {
      const response = await completeMutation.mutateAsync(values);
      setAuthData(response.data);
      toast.success("Registration complete! Welcome back.");
      router.push("/dashboard");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to complete Registration");
    }
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-col space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-alpha">
          Complete Your Registration
        </h1>
        <p className="text-sm text-muted-foreground">
          Welcome, {initialData.firstName}! Set up your account to get started as a {initialData.roleName}.
        </p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="firstName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-beta">First Name</FormLabel>
                  <FormControl>
                    <Input className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]" {...field} />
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
                    <Input className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="username"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <FormLabel className="text-beta">Username</FormLabel>
                  <div className="flex items-center h-4">
                    {usernameChecking && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                    {!usernameChecking && debouncedUsername.length >= 3 && (
                      usernameAvailable === true ? (
                        <CheckCircle2 className="h-4 w-4 text-green-500" />
                      ) : usernameAvailable === false ? (
                        <XCircle className="h-4 w-4 text-red-500" />
                      ) : null
                    )}
                  </div>
                </div>
                <FormControl>
                  <Input placeholder="username" className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]" {...field} />
                </FormControl>
                {usernameAvailable === false && !usernameChecking && (
                  <p className="text-[0.8rem] font-medium text-destructive">Username is already taken</p>
                )}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="phone"
            render={({ field }) => (
              <FormItem>
                <div className="flex items-center justify-between">
                  <FormLabel className="text-beta">Phone Number</FormLabel>
                  <div className="flex items-center h-4">
                    {phoneChecking && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                    {!phoneChecking && debouncedPhone.length >= 10 && (
                      phoneAvailable === true ? (
                        <CheckCircle2 className="h-4 w-4 text-green-500" />
                      ) : phoneAvailable === false ? (
                        <XCircle className="h-4 w-4 text-red-500" />
                      ) : null
                    )}
                  </div>
                </div>
                <FormControl>
                  <Input placeholder="080XXXXXXXX" className="dark:bg-[#1D1F23] border-[#EAECF0] dark:border-[#1D1F23]" {...field} />
                </FormControl>
                {phoneAvailable === false && !phoneChecking && (
                  <p className="text-[0.8rem] font-medium text-destructive">Phone number is already associated with an account</p>
                )}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-beta">Password</FormLabel>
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

          <Button 
            type="submit" 
            className="w-full bg-blue-600 hover:bg-blue-700 text-white mt-4"
            disabled={completeMutation.isPending || usernameAvailable === false || phoneAvailable === false}
          >
            {completeMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : "Complete Registration"}
          </Button>
        </form>
      </Form>
    </div>
  );
}
