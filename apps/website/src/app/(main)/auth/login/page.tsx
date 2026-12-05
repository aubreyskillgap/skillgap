"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2, AlertCircle } from "lucide-react";

import { useValidateInviteToken } from "@/hooks/api/queries/use-admin-invites";
import { Button } from "@/components/ui/button";
import { LoginForm } from "../_components/login-form";
import { CompleteSignupForm } from "../_components/complete-signup-form";
import { AuthLayout } from "../_components/auth-layout";

function LoginContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const { 
    data: inviteData, 
    isLoading, 
    isError 
  } = useValidateInviteToken(token || "");

  // Invitation Token Loading State
  if (token && isLoading) {
    return (
      <AuthLayout>
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground animate-pulse">Validating invitation...</p>
        </div>
      </AuthLayout>
    );
  }

  // Invitation Token Error State
  if (token && isError) {
    return (
      <AuthLayout>
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4 text-center px-4">
          <div className="bg-red-50 dark:bg-red-950/20 p-3 rounded-full">
            <AlertCircle className="h-8 w-8 text-red-600" />
          </div>
          <h2 className="text-xl font-semibold text-alpha">Invalid Invitation</h2>
          <p className="text-sm text-muted-foreground max-w-[300px]">
            This invitation link is invalid, expired, or has already been used.
          </p>
          <Button asChild variant="outline" className="mt-4">
            <Link href="/auth/login">Back to Login</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  // Complete Registration state (Invited Admins)
  if (token && inviteData) {
    return (
      <AuthLayout>
        <CompleteSignupForm token={token} initialData={inviteData} />
      </AuthLayout>
    );
  }

  // Standard Login state
  return (
    <AuthLayout
      header={
        <>
          <div className="text-2xl font-medium tracking-tight">Welcome Back</div>
          <div className="mx-auto max-w-xl text-muted-foreground">
            Please enter your email and password to continue
          </div>
        </>
      }
    >
      <LoginForm />
      <p className="text-center text-muted-foreground text-xs mt-6">
        Forgot your password?{" "}
        <Link prefetch={false} href="/auth/forgot-password" className="text-primary font-medium hover:underline">
          Reset Password
        </Link>
      </p>
    </AuthLayout>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-background">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <LoginContent />
    </React.Suspense>
  );
}
